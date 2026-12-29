interface Job {
    id: string;
    status: string;
    order: number;
    priority: number;
}

class JobQueue {
    private jobs = new Map<string, Job>();
    private pending: Job[] = [];
    private order = 0;

    // Highest priority first, then first in, first out
    private insert(job: Job) {
        const at = this.pending.findIndex(
            (other) => other.priority < job.priority || (other.priority === job.priority && other.order > job.order));
        this.pending.splice(at < 0 ? this.pending.length : at, 0, job);
    }

    enqueue(jobId: string, payload: Record<string, unknown>, priority = 0): boolean {
        if (this.jobs.has(jobId)) return false;
        const job: Job = { id: jobId, status: "pending", order: this.order++, priority };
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
        job.status = "failed";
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

    getFailedJobs(): string[] {
        return [...this.jobs.values()].filter((job) => job.status === "failed").map((job) => job.id).sort();
    }
}
