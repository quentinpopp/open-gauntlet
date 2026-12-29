import type { ChildProcessWithoutNullStreams } from 'node:child_process';

/** A language server running as a child process, spoken to over stdio. */

const REQUEST_TIMEOUT_MS = 20_000;

export interface LspMessage {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: { message: string };
}

export abstract class LanguageServerProcess {
  private buffer = Buffer.alloc(0);
  private nextId = 0;
  private pending = new Map<number, (message: LspMessage) => void>();
  private queue: Promise<unknown> = Promise.resolve();
  dead = false;
  ready!: Promise<void>;
  /** Resolves once the server has loaded the project (or has had long enough). */
  protected markLoaded: () => void = () => {};

  constructor(protected child: ChildProcessWithoutNullStreams) {
    child.stdout.on('data', (chunk: Buffer) => this.receive(chunk));
    child.stderr.resume();
    child.stdin.on('error', () => {});
    const stop = () => {
      this.dead = true;
      for (const resolve of this.pending.values()) resolve({ error: { message: 'Language server stopped' } });
      this.pending.clear();
      this.markLoaded();
    };
    child.on('exit', stop);
    child.on('error', stop);
  }

  /** Call at the end of the subclass constructor. */
  protected start(initialize: () => Promise<void>): void {
    this.ready = initialize().catch((err) => {
      // Give up on this process so that the next request starts a new one
      this.dead = true;
      this.child.kill();
      throw err;
    });
    this.ready.catch(() => {}); // nobody may be waiting yet
  }

  /** A promise for markLoaded that gives up waiting after timeoutMs. */
  protected loaded(timeoutMs: number): Promise<void> {
    return new Promise<void>((resolve) => {
      this.markLoaded = resolve;
      setTimeout(resolve, timeoutMs).unref();
    });
  }

  protected send(message: object): void {
    const body = JSON.stringify({ jsonrpc: '2.0', ...message });
    this.child.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
  }

  protected async request(method: string, params: unknown, timeoutMs = REQUEST_TIMEOUT_MS): Promise<unknown> {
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
    if (message.id === undefined) {
      this.onNotification(message);
      return;
    }
    // Requests from the server to us
    this.send({ id: message.id, result: this.onRequest(message) });
  }

  protected abstract onNotification(message: LspMessage): void;

  protected onRequest(message: LspMessage): unknown {
    if (message.method === 'workspace/configuration') {
      return (message.params?.items as unknown[]).map(() => null);
    }
    return null;
  }

  /** Requests share one virtual document, so they run one at a time. */
  protected enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(async () => {
      await this.ready;
      return task();
    });
    this.queue = result.catch(() => {});
    return result;
  }
}
