import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { findKotlinHome } from './kotlin';

/**
 * Code completion via JetBrains' Kotlin language server (kotlin-lsp), kept
 * running as a child process and spoken to over stdio.
 *
 * All editor tabs share one virtual solution.kt, so requests run one at a time
 * and each one sends the full document.
 */

const DATA_DIR = path.join(os.homedir(), '.open-gauntlet');
const WORKSPACE_DIR = path.join(DATA_DIR, 'lsp', 'workspace');
const SYSTEM_DIR = path.join(DATA_DIR, 'lsp', 'system');
const REQUEST_TIMEOUT_MS = 20_000;
const STARTUP_TIMEOUT_MS = 90_000;

export interface Position {
  line: number; // 0-based
  character: number;
}

export interface TextEdit {
  range: { start: Position; end: Position };
  newText: string;
}

export interface Completion {
  id: number;
  label: string;
  detail: string;
  description: string;
  kind?: number;
  sortText?: string;
}

interface LspItem {
  label: string;
  labelDetails?: { detail?: string; description?: string };
  kind?: number;
  sortText?: string;
  command?: { command: string; arguments?: unknown[] };
}

interface LspMessage {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: { message: string };
}

interface ApplyEditParams {
  edit: { documentChanges?: { edits: TextEdit[] }[]; changes?: Record<string, TextEdit[]> };
}

function findServer(): string | null {
  const home = process.env.KOTLIN_LSP_HOME || path.join(DATA_DIR, 'kotlin-lsp');
  const exe = path.join(home, 'bin', process.platform === 'win32' ? 'intellij-server.exe' : 'intellij-server');
  return existsSync(exe) ? exe : null;
}

/** Describes a one-file project to the server, so it needs no Gradle or Maven. */
async function writeWorkspace(serverExe: string): Promise<void> {
  // The server ships its own JDK, which is all completion needs
  const jdk = path.join(path.dirname(path.dirname(serverExe)), 'jbr');
  const workspace = {
    modules: [
      {
        name: 'main',
        type: 'JAVA_MODULE',
        dependencies: [
          { type: 'moduleSource' },
          { type: 'sdk', name: 'jdk', kind: 'JavaSDK' },
          { type: 'library', name: 'kotlin-stdlib', scope: 'compile' },
        ],
        contentRoots: [{ path: '<WORKSPACE>/', sourceRoots: [{ path: '<WORKSPACE>/', type: 'java-source' }] }],
      },
    ],
    libraries: [
      {
        name: 'kotlin-stdlib',
        type: 'java-imported',
        roots: [{ path: path.join(findKotlinHome(), 'lib', 'kotlin-stdlib.jar'), type: 'CLASSES' }],
      },
    ],
    sdks: [{ name: 'jdk', type: 'JavaSDK', version: '25', homePath: jdk, additionalData: '' }],
  };
  await mkdir(WORKSPACE_DIR, { recursive: true });
  await writeFile(path.join(WORKSPACE_DIR, 'workspace.json'), JSON.stringify(workspace, null, 2));
  // The editor's text is only sent over the protocol, but the file has to exist:
  // without it, the server can't resolve classes that the document declares itself
  await writeFile(path.join(WORKSPACE_DIR, 'solution.kt'), '');
}

class KotlinLanguageServer {
  private buffer = Buffer.alloc(0);
  private nextId = 0;
  private version = 0;
  private pending = new Map<number, (message: LspMessage) => void>();
  private queue: Promise<unknown> = Promise.resolve();
  private uri = pathToFileURL(path.join(WORKSPACE_DIR, 'solution.kt')).href;
  private lastItems: LspItem[] = [];
  private lastCode = '';
  private capturedEdits: TextEdit[] = [];
  private imported: () => void = () => {};
  dead = false;
  readonly ready: Promise<void>;

  constructor(private child: ChildProcessWithoutNullStreams) {
    child.stdout.on('data', (chunk: Buffer) => this.receive(chunk));
    child.stderr.resume();
    child.stdin.on('error', () => {});
    const stop = () => {
      this.dead = true;
      for (const resolve of this.pending.values()) resolve({ error: { message: 'Language server stopped' } });
      this.pending.clear();
      this.imported();
    };
    child.on('exit', stop);
    child.on('error', stop);
    this.ready = this.initialize().catch((err) => {
      // Give up on this process so that the next request starts a new one
      this.dead = true;
      child.kill();
      throw err;
    });
    this.ready.catch(() => {}); // nobody may be waiting yet
  }

  private async initialize(): Promise<void> {
    const rootUri = pathToFileURL(WORKSPACE_DIR).href;
    const imported = new Promise<void>((resolve) => {
      this.imported = resolve;
      setTimeout(resolve, STARTUP_TIMEOUT_MS).unref();
    });
    await this.request(
      'initialize',
      {
        processId: process.pid,
        rootUri,
        workspaceFolders: [{ uri: rootUri, name: 'open-gauntlet' }],
        capabilities: { textDocument: { completion: { completionItem: { snippetSupport: true } } } },
      },
      STARTUP_TIMEOUT_MS
    );
    this.send({ method: 'initialized', params: {} });
    this.send({
      method: 'textDocument/didOpen',
      params: { textDocument: { uri: this.uri, languageId: 'kotlin', version: ++this.version, text: '' } },
    });
    await imported;
  }

  private send(message: object): void {
    const body = JSON.stringify({ jsonrpc: '2.0', ...message });
    this.child.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
  }

  private async request(method: string, params: unknown, timeoutMs = REQUEST_TIMEOUT_MS): Promise<unknown> {
    if (this.dead) throw new Error('Language server stopped');
    const id = ++this.nextId;
    const response = await new Promise<LspMessage>((resolve) => {
      const timer = setTimeout(() => resolve({ error: { message: `${method} timed out` } }), timeoutMs);
      this.pending.set(id, (message) => {
        clearTimeout(timer);
        resolve(message);
      });
      this.send({ id, method, params });
    });
    this.pending.delete(id);
    if (response.error) throw new Error(response.error.message);
    return response.result;
  }

  private receive(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    for (;;) {
      const headerEnd = this.buffer.indexOf('\r\n\r\n');
      if (headerEnd < 0) return;
      const length = Number(/Content-Length: (\d+)/i.exec(this.buffer.subarray(0, headerEnd).toString())?.[1]);
      const end = headerEnd + 4 + length;
      if (this.buffer.length < end) return;
      const message: LspMessage = JSON.parse(this.buffer.subarray(headerEnd + 4, end).toString());
      this.buffer = this.buffer.subarray(end);
      this.handle(message);
    }
  }

  private handle(message: LspMessage): void {
    if (!message.method) {
      if (message.id !== undefined) this.pending.get(message.id)?.(message);
      return;
    }
    if (message.method === 'intellij/workspaceImportState' && message.params?.phase === 'FINISHED') {
      this.imported();
    }
    if (message.id === undefined) return; // other notifications

    // Requests from the server to us
    let result: unknown = null;
    if (message.method === 'workspace/applyEdit') {
      const { edit } = message.params as unknown as ApplyEditParams;
      this.capturedEdits.push(
        ...(edit.documentChanges?.flatMap((c) => c.edits) ?? Object.values(edit.changes ?? {}).flat())
      );
      result = { applied: true };
    } else if (message.method === 'workspace/configuration') {
      result = (message.params?.items as unknown[]).map(() => null);
    }
    this.send({ id: message.id, result });
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(async () => {
      await this.ready;
      return task();
    });
    this.queue = result.catch(() => {});
    return result;
  }

  complete(code: string, position: Position): Promise<Completion[]> {
    return this.enqueue(async () => {
      this.send({
        method: 'textDocument/didChange',
        params: { textDocument: { uri: this.uri, version: ++this.version }, contentChanges: [{ text: code }] },
      });
      const result = (await this.request('textDocument/completion', {
        textDocument: { uri: this.uri },
        position,
        context: { triggerKind: 1 },
      })) as { items?: LspItem[] } | LspItem[] | null;

      this.lastCode = code;
      this.lastItems = (Array.isArray(result) ? result : result?.items ?? []).slice(0, 200);
      return this.lastItems.map((item, id) => ({
        id,
        label: item.label,
        detail: item.labelDetails?.detail ?? '',
        description: item.labelDetails?.description ?? '',
        kind: item.kind,
        sortText: item.sortText,
      }));
    });
  }

  /**
   * The server does not put the insert text into completion items. Accepting one
   * is a command that answers with the edits (including any new imports).
   */
  apply(code: string, id: number): Promise<TextEdit[]> {
    return this.enqueue(async () => {
      const command = this.lastItems[id]?.command;
      if (code !== this.lastCode || !command) return [];
      this.capturedEdits = [];
      await this.request('workspace/executeCommand', { command: command.command, arguments: command.arguments });
      return this.capturedEdits;
    });
  }
}

// Kept on globalThis so that hot reloading doesn't start a second server
const store = globalThis as unknown as { kotlinLsp?: Promise<KotlinLanguageServer> };

async function start(serverExe: string): Promise<KotlinLanguageServer> {
  await writeWorkspace(serverExe);
  const child = spawn(serverExe, ['--stdio', `--system-path=${SYSTEM_DIR}`, '--data-sharing=none']);
  return new KotlinLanguageServer(child);
}

/** Returns null if the language server is not installed. */
export async function getKotlinLanguageServer(): Promise<KotlinLanguageServer | null> {
  const serverExe = findServer();
  if (!serverExe) return null;

  const running = await store.kotlinLsp?.catch(() => undefined);
  if (running && !running.dead) return running;

  store.kotlinLsp = start(serverExe);
  return store.kotlinLsp;
}
