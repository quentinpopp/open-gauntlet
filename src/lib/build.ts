import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import ts from 'typescript';
import { buildKotlin, findJava } from './kotlin';
import { RUST_PRELUDE } from './harnesses/rust';

const execFileAsync = promisify(execFile);

// The first compile after a reboot can be slow, so it gets its own, generous limit.
const COMPILE_TIMEOUT_MS = 120_000;
const EXE = process.platform === 'win32' ? '.exe' : '';

/** The command that runs a compiled program. */
export interface Build {
  command: string;
  args: string[];
  /** Compiler output; only set when compilation failed. */
  error?: string;
}

/**
 * Find a tool on PATH or in its usual install folder. The fallback helps a
 * terminal that was opened before the tool was installed.
 */
export function findTool(name: string, ...fallbackDirs: string[]): string {
  const exe = name + EXE;
  const onPath = (process.env.PATH || '').split(path.delimiter).some((dir) => dir && existsSync(path.join(dir, exe)));
  if (onPath) return name;
  const found = fallbackDirs.map((dir) => path.join(dir, exe)).find(existsSync);
  return found ?? name;
}

export function findGo(): string {
  return findTool(
    'go',
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Go', 'bin'),
    '/usr/local/go/bin'
  );
}

export function findRustTool(name: string): string {
  return findTool(name, path.join(os.homedir(), '.cargo', 'bin'));
}

async function compile(
  command: string,
  args: string[],
  cwd: string,
  install: string,
  env?: NodeJS.ProcessEnv
): Promise<string | undefined> {
  try {
    await execFileAsync(command, args, { cwd, env, timeout: COMPILE_TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024 });
  } catch (err) {
    const e = err as { code?: number | string; stdout?: string; stderr?: string; killed?: boolean };
    if (e.code === 'ENOENT') throw new Error(install);
    if (e.killed) return 'Compilation timed out.';
    return (`${e.stderr ?? ''}${e.stdout ?? ''}` || String(err)).replaceAll(cwd + path.sep, '');
  }
}

async function buildJava(base: string, cwd: string): Promise<Build> {
  const java = findJava();
  const javac = java === 'java' ? 'javac' : path.join(path.dirname(java), 'javac' + EXE);
  // One folder per entry file: a custom run may overlap with a test run
  const classes = `.java-${base}`;
  const out = path.join(cwd, classes);
  // Never run stale classes if this compile fails
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  // A public class would have to live in a file named after it
  const solution = await readFile(path.join(cwd, 'solution.java'), 'utf-8');
  await writeFile(
    path.join(out, 'solution.java'),
    solution.replace(/^public\s+(?=(?:(?:final|abstract|sealed|non-sealed)\s+)*(?:class|interface|enum|record)\b)/gm, '')
  );

  const error = await compile(
    javac,
    ['-encoding', 'UTF-8', '-nowarn', '-d', classes, path.join(classes, 'solution.java'), `${base}.java`],
    cwd,
    'Could not find javac. Install a JDK (17 or newer) and set JAVA_HOME or add it to your PATH.'
  );
  return {
    command: java,
    args: ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-Dstderr.encoding=UTF-8', '-cp', classes,
      base === 'harness' ? 'Harness' : 'CustomTest'],
    error: error?.replaceAll(classes + path.sep, ''),
  };
}

/** Where a line of the concatenated file is in the user's own files. */
export function describeTypeScriptLine(line: number, solutionLines: number, base: string): string {
  if (line <= solutionLines) return `line ${line}`;
  // What follows the solution is the custom test, or the harness after an unclosed bracket
  return base === 'custom_test'
    ? `test code line ${line - solutionLines}`
    : 'end of solution.ts (check for an unclosed bracket)';
}

/** Types are stripped, not checked: the editor already underlines type errors. */
async function buildTypeScript(base: string, cwd: string): Promise<Build> {
  // One file, solution first, so that its line numbers stay the same
  const solution = await readFile(path.join(cwd, 'solution.ts'), 'utf-8');
  const source =
    solution +
    '\n' +
    (await readFile(path.join(cwd, `${base}.ts`), 'utf-8'));
  const bundle = `${base}.bundle.ts`;
  const result = ts.transpileModule(source, {
    fileName: bundle,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      inlineSourceMap: true,
      inlineSources: true,
    },
  });
  const solutionLines = solution.split('\n').length;
  const errors = (result.diagnostics ?? []).map((d) => {
    const line = d.file && d.start !== undefined ? d.file.getLineAndCharacterOfPosition(d.start).line + 1 : null;
    const where = line === null ? 'solution.ts' : describeTypeScriptLine(line, solutionLines, base);
    return `${where}: ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`;
  });
  const output = `${base}.bundle.js`;
  await writeFile(path.join(cwd, output), result.outputText);
  return {
    command: process.execPath,
    args: ['--enable-source-maps', output],
    error: errors.length ? errors.join('\n') : undefined,
  };
}

async function buildGo(base: string, cwd: string): Promise<Build> {
  // go build skips files ending in _test.go, so the custom test gets another name
  let entry = `${base}.go`;
  if (base === 'custom_test') {
    entry = 'custom_main.go';
    await writeFile(path.join(cwd, entry), await readFile(path.join(cwd, `${base}.go`), 'utf-8'));
  }
  const binary = base + '.bin' + EXE;
  await rm(path.join(cwd, binary), { force: true });
  const error = await compile(
    findGo(),
    ['build', '-o', binary, 'solution.go', entry],
    cwd,
    'Could not find go. Install it from https://go.dev/dl/ (Windows: winget install GoLang.Go).',
    { ...process.env, GOTOOLCHAIN: 'local', GOWORK: 'off', GOFLAGS: '' }
  );
  return { command: path.join(cwd, binary), args: [], error };
}

async function buildRust(base: string, cwd: string): Promise<Build> {
  await writeFile(path.join(cwd, 'prelude.rs'), RUST_PRELUDE);
  const binary = base + '.bin' + EXE;
  await rm(path.join(cwd, binary), { force: true });
  const error = await compile(
    findRustTool('rustc'),
    // Optimized, because some levels have time limits
    ['--edition', '2021', '-O', '-A', 'warnings', '--crate-name', base, '-o', binary, `${base}.rs`],
    cwd,
    'Could not find rustc. Install Rust from https://rustup.rs (Windows: winget install Rustlang.Rustup).'
  );
  return { command: path.join(cwd, binary), args: [], error };
}

const BUILDERS: Record<string, (base: string, cwd: string) => Promise<Build>> = {
  java: buildJava,
  typescript: buildTypeScript,
  go: buildGo,
  rust: buildRust,
};

export function isCompiled(language: string): boolean {
  return language === 'kotlin' || Object.hasOwn(BUILDERS, language);
}

/** Compile the solution together with an entry file (harness.* or custom_test.*). */
export function build(language: string, entryFile: string, cwd: string): Promise<Build> {
  if (language === 'kotlin') return buildKotlin(entryFile, cwd);
  return BUILDERS[language](path.basename(entryFile, path.extname(entryFile)), cwd);
}
