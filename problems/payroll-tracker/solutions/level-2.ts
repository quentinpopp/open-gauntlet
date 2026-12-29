interface Worker {
    entryTime: number | null;
    totalTime: number;
}

class PayrollTracker {
    private workers = new Map<string, Worker>();

    addWorker(workerId: string, position: string, compensation: number): boolean {
        if (this.workers.has(workerId)) return false;
        this.workers.set(workerId, { entryTime: null, totalTime: 0 });
        return true;
    }

    register(workerId: string, timestamp: number): string | null {
        const worker = this.workers.get(workerId);
        if (!worker) return null;
        if (worker.entryTime === null) {
            worker.entryTime = timestamp;
        } else {
            worker.totalTime += timestamp - worker.entryTime;
            worker.entryTime = null;
        }
        return "registered";
    }

    getTotal(workerId: string): number | null {
        return this.workers.get(workerId)?.totalTime ?? null;
    }

    topWorkers(n: number): string[] {
        return [...this.workers]
            .sort(([a, x], [b, y]) => y.totalTime - x.totalTime || (a < b ? -1 : 1))
            .slice(0, n)
            .map(([id, worker]) => `${id}(${worker.totalTime})`);
    }
}
