import { execFile } from 'node:child_process';
import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { compileWithDaemon, isDaemonRunning } from './kotlin-daemon';

const execFileAsync = promisify(execFile);

// The first compile after a reboot can be slow, so it gets its own, generous limit.
const COMPILE_TIMEOUT_MS = 120_000;

export function findJava(): string {
  const exe = process.platform === 'win32' ? 'java.exe' : 'java';
  const javaHome = process.env.JAVA_HOME;
  if (javaHome && existsSync(path.join(javaHome, 'bin', exe))) {
    return path.join(javaHome, 'bin', exe);
  }
  const onPath = (process.env.PATH || '').split(path.delimiter).some((dir) => dir && existsSync(path.join(dir, exe)));
  return onPath ? 'java' : findInstalledJdk(exe) ?? 'java';
}

/**
 * Windows fallback: a terminal or IDE opened before the JDK was installed keeps
 * the old environment, so also look in the usual install folders.
 */
function findInstalledJdk(exe: string): string | undefined {
  if (process.platform !== 'win32') return undefined;
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  for (const vendor of ['Eclipse Adoptium', 'Java', 'Microsoft']) {
    const root = path.join(programFiles, vendor);
    if (!existsSync(root)) continue;
    // Newest version first
    const versions = readdirSync(root).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const version of versions) {
      const java = path.join(root, version, 'bin', exe);
      if (/jdk/i.test(version) && existsSync(java)) return java;
    }
  }
  return undefined;
}

/**
 * Locate the Kotlin compiler directory (the one containing lib/kotlin-compiler.jar).
 * Checked in order: KOTLIN_HOME, kotlinc on PATH, ~/.open-gauntlet/kotlinc.
 *
 * The compiler jar is started through java directly because Node refuses to
 * execFile the kotlinc.bat wrapper on Windows.
 */
export function findKotlinHome(): string {
  const candidates: string[] = [];
  if (process.env.KOTLIN_HOME) candidates.push(process.env.KOTLIN_HOME);

  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    const script = path.join(dir, process.platform === 'win32' ? 'kotlinc.bat' : 'kotlinc');
    if (dir && existsSync(script)) {
      const home = path.dirname(path.dirname(realpathSync(script)));
      // Homebrew keeps the compiler under libexec
      candidates.push(home, path.join(home, 'libexec'));
    }
  }

  candidates.push(path.join(os.homedir(), '.open-gauntlet', 'kotlinc'));

  const found = candidates.find((c) => existsSync(path.join(c, 'lib', 'kotlin-compiler.jar')));
  if (!found) {
    throw new Error(
      'Could not find the Kotlin compiler. Set KOTLIN_HOME, put kotlinc on your PATH, ' +
        'or unzip it to ~/.open-gauntlet/kotlinc (see README).'
    );
  }
  return found;
}

export interface KotlinBuild {
  command: string;
  args: string[];
  /** Compiler output; only set when compilation failed. */
  error?: string;
}

/**
 * Compile solution.kt together with an entry file (harness.kt or custom_test.kt)
 * and return the command that runs the result.
 */
export async function buildKotlin(entryFile: string, cwd: string): Promise<KotlinBuild> {
  const java = findJava();
  const home = findKotlinHome();

  const base = path.basename(entryFile, '.kt');
  const jar = `${base}.jar`;
  // Kotlin's naming rule for the class holding top-level functions of a file
  const mainClass = `${base.charAt(0).toUpperCase()}${base.slice(1)}Kt`;

  // Never run a stale jar if this compile fails
  await rm(path.join(cwd, jar), { force: true });

  // The libraries are used where they are instead of being copied into every jar
  const libraries = ['kotlin-stdlib.jar', 'kotlin-reflect.jar'].map((lib) => path.join(home, 'lib', lib));
  const build: KotlinBuild = {
    command: java,
    args: [
      '-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-Dstderr.encoding=UTF-8',
      '-cp', [jar, ...libraries].join(path.delimiter), mainClass,
    ],
  };

  const error = await compileKotlin(java, home, cwd, ['solution.kt', entryFile], jar);
  if (error !== undefined) build.error = error.replaceAll(cwd + path.sep, '');

  return build;
}

const compilerJar = (home: string) => path.join(home, 'lib', 'kotlin-compiler.jar');

const compilerArgs = (home: string, sources: string[], jar: string) => [
  '-kotlin-home', home,
  ...sources,
  '-nowarn',
  '-d', jar,
];

/** Compile with the server; null if there is none to use. */
function compileWithServer(java: string, home: string, cwd: string, sources: string[], jar: string) {
  // Absolute paths, because the server has its own working directory
  const absolute = (name: string) => path.resolve(cwd, name);
  const args = compilerArgs(home, sources.map(absolute), absolute(jar));
  return compileWithDaemon(java, compilerJar(home), args, COMPILE_TIMEOUT_MS);
}

/** Compile into a jar; returns the compiler's messages if that fails. */
async function compileKotlin(
  java: string,
  home: string,
  cwd: string,
  sources: string[],
  jar: string
): Promise<string | undefined> {
  const result = await compileWithServer(java, home, cwd, sources, jar);
  if (result) return result.ok ? undefined : result.output;

  // Without the server, start the compiler just for this run
  try {
    await execFileAsync(java, ['-jar', compilerJar(home), ...compilerArgs(home, sources, jar)], {
      cwd,
      timeout: COMPILE_TIMEOUT_MS,
      maxBuffer: 10 * 1024 * 1024,
    });
  } catch (err) {
    const e = err as { code?: number | string; stderr?: string; killed?: boolean };
    if (e.code === 'ENOENT') {
      throw new Error('Could not find java. Install a JDK (17 or newer) and set JAVA_HOME or add it to your PATH.');
    }
    return e.killed ? 'Kotlin compilation timed out.' : e.stderr || String(err);
  }
}

// The warm-up in progress. Kept on globalThis so that all API routes share it.
const warming = globalThis as unknown as { kotlinWarmUp?: Promise<void> };

/**
 * Start the compiler server and let it compile something small, so that the
 * first Run of a session doesn't wait for it. Never rejects.
 */
export function warmUpKotlin(): Promise<void> {
  if (isDaemonRunning()) return Promise.resolve();
  warming.kotlinWarmUp ??= compileSample()
    // A missing JDK or compiler is reported by the first Run
    .catch(() => {})
    .finally(() => (warming.kotlinWarmUp = undefined));
  return warming.kotlinWarmUp;
}

async function compileSample(): Promise<void> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'open-gauntlet-kotlin-'));
  try {
    await writeFile(path.join(dir, 'warmup.kt'), 'fun main() { println(listOf(1, 2).map { it * 2 }) }\n');
    // Only for the server: without one there is nothing to warm up
    await compileWithServer(findJava(), findKotlinHome(), dir, ['warmup.kt'], 'warmup.jar');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
