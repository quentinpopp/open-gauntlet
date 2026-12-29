import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { findGo, findRustTool, findTool } from './build';
import { findJava } from './kotlin';
import { LanguageServerProcess, type LspMessage } from './lsp-process';
import type { Position, TextEdit } from './kotlin-lsp';

/**
 * Code completion for Go (gopls), Rust (rust-analyzer) and Java (Eclipse JDT LS).
 * TypeScript needs none of this, the editor has its own, and Kotlin has kotlin-lsp.ts.
 */

const DATA_DIR = path.join(os.homedir(), '.open-gauntlet');
const STARTUP_TIMEOUT_MS = 90_000;

export interface Suggestion {
  label: string;
  detail: string;
  kind?: number;
  sortText?: string;
  filterText?: string;
  insertText: string;
  isSnippet: boolean;
  /** Where the replaced text starts; the word before the cursor if absent. */
  start?: Position;
  /** Edits elsewhere, such as a new import */
  extraEdits: TextEdit[];
}

interface LspItem {
  label: string;
  detail?: string;
  kind?: number;
  sortText?: string;
  filterText?: string;
  insertText?: string;
  insertTextFormat?: number;
  textEdit?: { newText: string; range?: TextEdit['range']; insert?: TextEdit['range'] };
  additionalTextEdits?: TextEdit[];
}

type Command = { command: string; args: string[] };

interface Server {
  languageId: string;
  /** The files of a one-file project; the value of the document is sent over the protocol. */
  files: Record<string, string>;
  document: string;
  /** Returns null if the server is not installed. */
  command(): Command | null | Promise<Command | null>;
  /** True for the notification that says the project is loaded; absent: no need to wait. */
  isLoaded?(message: LspMessage): boolean;
  options?: object;
}

function installed(command: string): boolean {
  return command !== path.basename(command) || (process.env.PATH || '').split(path.delimiter).some(
    (dir) => dir && ['', '.exe'].some((ext) => existsSync(path.join(dir, command + ext)))
  );
}

const RETRY_AFTER_MS = 60_000;
let analyzerCheck: { works: Promise<boolean>; at: number; failed: boolean } | undefined;

/**
 * rustup puts a rust-analyzer proxy on the disk even without the component, so
 * only running it tells. A failure is remembered for a while.
 */
function rustAnalyzerWorks(command: string): Promise<boolean> {
  if (!analyzerCheck || (analyzerCheck.failed && Date.now() - analyzerCheck.at > RETRY_AFTER_MS)) {
    const check = { at: Date.now(), failed: false, works: Promise.resolve(false) };
    check.works = promisify(execFile)(command, ['--version'], { timeout: 20_000 }).then(
      () => true,
      () => {
        check.failed = true;
        return false;
      }
    );
    analyzerCheck = check;
  }
  return analyzerCheck.works;
}

function findJdtls(): { command: string; args: string[] } | null {
  const home = process.env.JDTLS_HOME || path.join(DATA_DIR, 'jdtls');
  const plugins = path.join(home, 'plugins');
  if (!existsSync(plugins)) return null;
  const launcher = readdirSync(plugins).find((f) => /^org\.eclipse\.equinox\.launcher_.*\.jar$/.test(f));
  if (!launcher) return null;
  const config = { win32: 'config_win', darwin: 'config_mac' }[process.platform as string] ?? 'config_linux';
  return {
    command: findJava(),
    args: [
      '-Declipse.application=org.eclipse.jdt.ls.core.id1',
      '-Dosgi.bundles.defaultStartLevel=4',
      '-Declipse.product=org.eclipse.jdt.ls.core.product',
      '-Xmx1G',
      '--add-modules=ALL-SYSTEM',
      '--add-opens', 'java.base/java.util=ALL-UNNAMED',
      '--add-opens', 'java.base/java.lang=ALL-UNNAMED',
      '-jar', path.join(plugins, launcher),
      '-configuration', path.join(home, config),
      '-data', path.join(DATA_DIR, 'lsp', 'jdtls-data'),
    ],
  };
}

const SERVERS: Record<string, Server> = {
  go: {
    languageId: 'go',
    files: { 'go.mod': 'module solution\n\ngo 1.22\n' },
    document: 'solution.go',
    command() {
      const gopls = findTool('gopls', path.join(process.env.GOPATH || path.join(os.homedir(), 'go'), 'bin'));
      return installed(gopls) ? { command: gopls, args: [] } : null;
    },
  },
  rust: {
    languageId: 'rust',
    files: { 'Cargo.toml': '[package]\nname = "solution"\nversion = "0.1.0"\nedition = "2021"\n\n[lib]\npath = "solution.rs"\n' },
    document: 'solution.rs',
    async command() {
      const analyzer = findRustTool('rust-analyzer');
      return (await rustAnalyzerWorks(analyzer)) ? { command: analyzer, args: [] } : null;
    },
    isLoaded: (m) => m.method === 'experimental/serverStatus' && m.params?.quiescent === true,
    // No builds in the background, only completion is used
    options: { checkOnSave: false, cargo: { buildScripts: { enable: false } }, procMacro: { enable: false } },
  },
  java: {
    languageId: 'java',
    files: {},
    document: 'solution.java',
    command: findJdtls,
    isLoaded: (m) => m.method === 'language/status' && m.params?.type === 'ServiceReady',
  },
};

class CompletionServer extends LanguageServerProcess {
  private version = 0;
  private readonly uri: string;

  constructor(child: ChildProcessWithoutNullStreams, private server: Server, private root: string) {
    super(child);
    this.uri = pathToFileURL(path.join(root, server.document)).href;
    this.start(() => this.initialize());
  }

  private async initialize(): Promise<void> {
    const rootUri = pathToFileURL(this.root).href;
    const loaded = this.server.isLoaded ? this.loaded(STARTUP_TIMEOUT_MS) : Promise.resolve();
    await this.request(
      'initialize',
      {
        processId: process.pid,
        rootUri,
        workspaceFolders: [{ uri: rootUri, name: 'open-gauntlet' }],
        initializationOptions: this.server.options,
        capabilities: {
          textDocument: { completion: { completionItem: { snippetSupport: true } } },
          workspace: { configuration: true },
          experimental: { serverStatusNotification: true },
        },
      },
      STARTUP_TIMEOUT_MS
    );
    this.send({ method: 'initialized', params: {} });
    this.send({
      method: 'textDocument/didOpen',
      params: { textDocument: { uri: this.uri, languageId: this.server.languageId, version: ++this.version, text: '' } },
    });
    await loaded;
  }

  protected onNotification(message: LspMessage): void {
    if (this.server.isLoaded?.(message)) this.markLoaded();
  }

  complete(code: string, position: Position): Promise<Suggestion[]> {
    return this.enqueue(async () => {
      this.send({
        method: 'textDocument/didChange',
        params: { textDocument: { uri: this.uri, version: ++this.version }, contentChanges: [{ text: code }] },
      });
      const ask = () => this.request('textDocument/completion', {
        textDocument: { uri: this.uri },
        position,
        context: { triggerKind: 1 },
      });
      // rust-analyzer rejects a request if it is still digesting the change
      const result = (await ask().catch(ask)) as { items?: LspItem[] } | LspItem[] | null;
      const items = Array.isArray(result) ? result : result?.items ?? [];

      return [...items]
        .sort((a, b) => (a.sortText ?? a.label).localeCompare(b.sortText ?? b.label))
        .slice(0, 500)
        .map((item) => ({
          label: item.label,
          detail: item.detail ?? '',
          kind: item.kind,
          sortText: item.sortText,
          filterText: item.filterText,
          insertText: item.textEdit?.newText ?? item.insertText ?? item.label,
          isSnippet: item.insertTextFormat === 2,
          start: (item.textEdit?.range ?? item.textEdit?.insert)?.start,
          extraEdits: item.additionalTextEdits ?? [],
        }));
    });
  }
}

// Kept on globalThis so that hot reloading doesn't start a second server
const store = globalThis as unknown as { completionServers?: Record<string, Promise<CompletionServer>> };

async function start(language: string, command: { command: string; args: string[] }): Promise<CompletionServer> {
  const server = SERVERS[language];
  const root = path.join(DATA_DIR, 'lsp', language);
  await mkdir(root, { recursive: true });
  // The document has to exist on disk, too
  for (const [name, content] of Object.entries({ ...server.files, [server.document]: '' })) {
    await writeFile(path.join(root, name), content);
  }
  const env = { ...process.env };
  if (language === 'go') {
    const go = findGo();
    if (go !== 'go') env.PATH = path.dirname(go) + path.delimiter + env.PATH;
  }
  return new CompletionServer(spawn(command.command, command.args, { cwd: root, env }), server, root);
}

/** Returns null if there is no language server for this language or it is not installed. */
export async function getCompletionServer(language: string): Promise<CompletionServer | null> {
  if (!Object.hasOwn(SERVERS, language)) return null;
  const command = await SERVERS[language].command();
  if (!command) return null;

  const servers = (store.completionServers ??= {});
  const running = await servers[language]?.catch(() => undefined);
  if (running && !running.dead) return running;

  servers[language] = start(language, command);
  return servers[language];
}
