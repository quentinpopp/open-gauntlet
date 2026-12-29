import { execFile } from 'node:child_process';
import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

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

  const build: KotlinBuild = {
    command: java,
    args: ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-Dstderr.encoding=UTF-8', '-cp', jar, mainClass],
  };

  try {
    await execFileAsync(
      java,
      [
        '-jar', path.join(home, 'lib', 'kotlin-compiler.jar'),
        '-kotlin-home', home,
        'solution.kt', entryFile,
        '-include-runtime',
        '-nowarn',
        '-d', jar,
      ],
      { cwd, timeout: COMPILE_TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024 }
    );
  } catch (err) {
    const e = err as { code?: number | string; stderr?: string; killed?: boolean };
    if (e.code === 'ENOENT') {
      throw new Error('Could not find java. Install a JDK (17 or newer) and set JAVA_HOME or add it to your PATH.');
    }
    build.error = e.killed
      ? 'Kotlin compilation timed out.'
      : (e.stderr || String(err)).replaceAll(cwd + path.sep, '');
  }

  return build;
}
