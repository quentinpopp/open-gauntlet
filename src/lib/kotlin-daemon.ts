import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import type { Socket } from 'node:net';
import path from 'node:path';
import { createInterface } from 'node:readline';

/**
 * A Kotlin compiler that stays running. Starting one for every run takes several
 * seconds; a warm one compiles a solution in about a second.
 */

const START_TIMEOUT_MS = 30_000;
// Give the memory back when nobody is practising
const IDLE_MS = 30 * 60_000;
// After a failed start, don't try again for a while
const RETRY_MS = 60_000;

export interface CompileResult {
  ok: boolean;
  /** Compiler messages */
  output: string;
}

interface Daemon {
  child: ChildProcessWithoutNullStreams;
  /** Resolves with the next line of the server, or null once it has ended */
  nextLine: () => Promise<string | null>;
  idle?: NodeJS.Timeout;
}

interface State {
  daemon?: Daemon;
  failedAt?: number;
  /** The end of the queue: one request at a time */
  queue: Promise<unknown>;
}

// Kept on globalThis so that all API routes and dev reloads share one compiler
const state = ((globalThis as unknown as { kotlinDaemon?: State }).kotlinDaemon ??= { queue: Promise.resolve() });

function stop(daemon: Daemon) {
  clearTimeout(daemon.idle);
  if (state.daemon === daemon) state.daemon = undefined;
  daemon.child.kill();
}

/** The next line, or undefined if none arrives in time. */
async function lineWithin(daemon: Daemon, ms: number): Promise<string | null | undefined> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), ms);
  });
  try {
    return await Promise.race([daemon.nextLine(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Java reads file names with the locale's encoding, which without a UTF-8 locale is ASCII. */
function environment(): NodeJS.ProcessEnv {
  const locale = process.env.LC_ALL || process.env.LC_CTYPE || process.env.LANG || '';
  const utf8 = process.platform === 'win32' || /utf-?8/i.test(locale);
  return utf8 ? process.env : { ...process.env, LC_ALL: 'C.UTF-8' };
}

async function start(java: string, compilerJar: string): Promise<Daemon | null> {
  if (state.failedAt && Date.now() - state.failedAt < RETRY_MS) return null;

  const child = spawn(
    java,
    [
      '-Xmx1g',
      // Keep the compiler's environment, not only its classes, between compiles
      '-Dkotlin.environment.keepalive=true',
      '-cp', compilerJar,
      path.join(process.cwd(), 'tools', 'KotlinCompileServer.java'),
    ],
    { stdio: 'pipe', env: environment() }
  );
  // The server ends by itself when our end of stdin closes. Neither the process
  // nor its pipes may keep Node alive; a waiting request has its timer for that.
  child.unref();
  for (const pipe of [child.stdin, child.stdout, child.stderr]) (pipe as unknown as Socket).unref();
  let errors = '';
  child.stderr.on('data', (chunk) => (errors = (errors + chunk).slice(-2000)));
  child.on('error', (err) => (errors += err.message));
  // Writing to a server that just ended must not crash the app
  child.stdin.on('error', () => {});

  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const daemon: Daemon = {
    child,
    nextLine: () => lines.next().then((l) => (l.done ? null : l.value)),
  };

  if ((await lineWithin(daemon, START_TIMEOUT_MS)) !== 'ready') {
    console.warn(`Kotlin compile server did not start, compiling without it. ${errors}`);
    state.failedAt = Date.now();
    child.kill();
    return null;
  }
  // If it ends while idle, the next warm-up or run has to start a new one
  child.once('exit', () => stop(daemon));
  return daemon;
}

async function request(java: string, compilerJar: string, args: string[], timeoutMs: number): Promise<CompileResult | null> {
  const daemon = (state.daemon ??= (await start(java, compilerJar)) ?? undefined);
  if (!daemon) return null;
  clearTimeout(daemon.idle);

  daemon.child.stdin.write(args.map((a) => Buffer.from(a).toString('base64')).join('\t') + '\n');
  const answer = await lineWithin(daemon, timeoutMs);
  if (answer === undefined) {
    stop(daemon);
    return { ok: false, output: 'Kotlin compilation timed out.' };
  }
  // It ended, or ran out of memory or crashed: leave this one to a fresh compiler
  const [code, messages = ''] = answer?.split(' ') ?? [];
  if (code !== 'OK' && code !== 'COMPILATION_ERROR') {
    stop(daemon);
    return null;
  }

  daemon.idle = setTimeout(() => stop(daemon), IDLE_MS);
  daemon.idle.unref();
  return { ok: code === 'OK', output: Buffer.from(messages, 'base64').toString('utf-8') };
}

/**
 * Compile with the running compiler, starting it if needed. Paths in `args` must
 * be absolute. Returns null if there is no usable compiler server.
 */
export function compileWithDaemon(
  java: string,
  compilerJar: string,
  args: string[],
  timeoutMs: number
): Promise<CompileResult | null> {
  const result = state.queue.then(() => request(java, compilerJar, args, timeoutMs));
  state.queue = result.catch(() => {});
  return result;
}

export function isDaemonRunning(): boolean {
  return state.daemon !== undefined;
}
