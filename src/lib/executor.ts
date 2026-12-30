import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { build, isCompiled } from './build';

const execFileAsync = promisify(execFile);

// Interpreted languages: binary candidates to try, in order
const CANDIDATES: Record<string, string[]> = {
  python: ['python3', 'python', 'py'],
  javascript: ['node'],
};

// Cache detected binaries so we only probe once
const resolvedBinaries: Record<string, string> = {};

/**
 * Detect the correct binary for a language by trying candidates with --version.
 * Caches result after first successful detection.
 */
export async function detectRuntime(language: string): Promise<string> {
  if (resolvedBinaries[language]) {
    return resolvedBinaries[language];
  }

  const candidates = CANDIDATES[language];
  if (!candidates) {
    throw new Error(`Unsupported language: ${language}`);
  }

  for (const candidate of candidates) {
    try {
      const { stdout } = await execFileAsync(candidate, ['--version'], {
        timeout: 5000,
      });
      // Guard against Windows Microsoft Store stub (returns empty or opens Store)
      if (stdout && stdout.trim().length > 0) {
        resolvedBinaries[language] = candidate;
        return candidate;
      }
    } catch {
      // This candidate doesn't work, try next
    }
  }

  throw new Error(
    `Could not find ${language} runtime. Tried: ${candidates.join(', ')}. ` +
    `Make sure ${language} is installed and on your PATH.`
  );
}

export interface ExecuteResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  executionTime: number;
  timedOut: boolean;
  /** The program was never started because it did not compile. */
  compileFailed?: boolean;
}

export interface Program {
  command: string;
  args: string[];
  env: NodeJS.ProcessEnv;
}

/** Compile the file if its language needs it, and say how to start it. */
export async function prepare(
  language: string,
  filePath: string,
  cwd: string
): Promise<{ program: Program } | { compileError: string }> {
  const env = { ...process.env };
  if (isCompiled(language)) {
    const { command, args, error } = await build(language, filePath, cwd);
    return error ? { compileError: error } : { program: { command, args, env } };
  }
  // Python-specific: prevent output buffering
  if (language === 'python') {
    env.PYTHONUNBUFFERED = '1';
    env.PYTHONDONTWRITEBYTECODE = '1';
  }
  return { program: { command: await detectRuntime(language), args: [filePath], env } };
}

/**
 * Execute a file using the appropriate language runtime.
 * Runs in the given working directory.
 */
export async function execute(
  language: string,
  filePath: string,
  cwd: string,
  timeoutMs: number = 30000
): Promise<ExecuteResult> {
  const startTime = Date.now();
  const prepared = await prepare(language, filePath, cwd);
  if ('compileError' in prepared) {
    return { stdout: '', stderr: prepared.compileError, exitCode: 1, executionTime: Date.now() - startTime,
      timedOut: false, compileFailed: true };
  }
  const { command, args, env } = prepared.program;

  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      cwd,
      timeout: timeoutMs,
      maxBuffer: 10 * 1024 * 1024, // 10MB
      env,
    });

    return {
      stdout,
      stderr,
      exitCode: 0,
      executionTime: Date.now() - startTime,
      timedOut: false,
    };
  } catch (err: unknown) {
    const execErr = err as {
      stdout?: string;
      stderr?: string;
      code?: number | string;
      killed?: boolean;
      signal?: string;
    };

    // execFile throws on non-zero exit, but stdout/stderr are still populated
    return {
      stdout: execErr.stdout || '',
      stderr: execErr.stderr || '',
      exitCode: typeof execErr.code === 'number' ? execErr.code : 1,
      executionTime: Date.now() - startTime,
      timedOut: execErr.killed === true || execErr.signal === 'SIGTERM',
    };
  }
}
