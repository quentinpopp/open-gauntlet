interface Job {
    id: string;
    status: string;
    order: number;
    priority: number;
    attempts: number;
    retryAt: number;
}

const byId = (a: Job, b: Job) => (a.id < b.id ? -1 : 1);

class JobQueue {
    private jobs = new Map<string, Job>();
    private pending: Job[] = [];
    private order = 0;
    private maxAttempts = 3;
    private baseBackoff = 5;

    // Highest priority first, then first in, first out
    private insert(job: Job) {
        const at = this.pending.findIndex(
            (other) => other.priority < job.priority || (other.priority === job.priority && other.order > job.order));
        this.pending.splice(at < 0 ? this.pending.length : at, 0, job);
    }

    enqueue(jobId: string, payload: Record<string, unknown>, priority = 0): boolean {
        if (this.jobs.has(jobId)) return false;
        const job: Job = { id: jobId, status: "pending", order: this.order++, priority, attempts: 0, retryAt: 0 };
        this.jobs.set(jobId, job);
        this.insert(job);
        return true;
    }

    dequeue(): string | null {
        const job = this.pending.shift();
        if (!job) return null;
        job.status = "running";
        return job.id;
    }

    private running(jobId: string): Job | null {
        const job = this.jobs.get(jobId);
        return job?.status === "running" ? job : null;
    }

    complete(jobId: string): boolean {
        const job = this.running(jobId);
        if (!job) return false;
        job.status = "completed";
        return true;
    }

    fail(jobId: string): boolean {
        const job = this.running(jobId);
        if (!job) return false;
        job.attempts++;
        if (job.attempts >= this.maxAttempts) {
            job.status = "dead_letter";
        } else {
            job.status = "retrying";
            job.retryAt += this.baseBackoff * 2 ** (job.attempts - 1); // exponential backoff
        }
        return true;
    }

    getStatus(jobId: string): string {
        return this.jobs.get(jobId)?.status ?? "not_found";
    }

    peek(n: number): string[] {
        return this.pending.slice(0, n).map((job) => job.id);
    }

    queueLength(): number {
        return this.pending.length;
    }

    configure(attempts: number, backoff: number): void {
        this.maxAttempts = attempts;
        this.baseBackoff = backoff;
    }

    private requeue(due: Job[]): string[] {
        due.sort(byId);
        for (const job of due) {
            job.status = "pending";
            this.insert(job);
        }
        return due.map((job) => job.id);
    }

    processRetries(timestamp: number): string[] {
        return this.requeue(
            [...this.jobs.values()].filter((job) => job.status === "retrying" && job.retryAt <= timestamp));
    }

    getDeadLetter(): [string, number][] {
        return [...this.jobs.values()]
            .filter((job) => job.status === "dead_letter")
            .sort(byId)
            .map((job) => [job.id, job.attempts]);
    }
}
