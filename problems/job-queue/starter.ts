// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: make them optional.

/** A FIFO work queue. Jobs go from pending to running to completed or failed. */
class JobQueue {
    /** Add a job to the queue. Returns true if added. */
    enqueue(jobId: string, payload: Record<string, unknown>): boolean {
        throw new TypeError("not implemented");
    }

    /** Take the oldest pending job and mark it as running, or null. */
    dequeue(): string | null {
        throw new TypeError("not implemented");
    }

    /** Mark a running job as completed. */
    complete(jobId: string): boolean {
        throw new TypeError("not implemented");
    }

    /** Mark a running job as failed. */
    fail(jobId: string): boolean {
        throw new TypeError("not implemented");
    }

    /** pending, running, completed, failed or not_found. */
    getStatus(jobId: string): string {
        throw new TypeError("not implemented");
    }
}
