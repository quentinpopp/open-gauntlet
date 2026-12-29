interface Job {
    id: string;
    status: string;
}

class JobQueue {
    private jobs = new Map<string, Job>();
    private pending: Job[] = [];

    enqueue(jobId: string, payload: Record<string, unknown>): boolean {
        if (this.jobs.has(jobId)) return false;
        const job: Job = { id: jobId, status: "pending" };
        this.jobs.set(jobId, job);
        this.pending.push(job);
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
}
