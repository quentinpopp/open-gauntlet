interface Worker {
    entryTime: number | null;
    totalTime: number;
    shifts: [start: number, end: number][];
    rates: [validFrom: number, rate: number][];
}

class PayrollTracker {
    private workers = new Map<string, Worker>();
    private doublePaid: [number, number][] = []; // sorted, non-overlapping

    addWorker(workerId: string, position: string, compensation: number): boolean {
        if (this.workers.has(workerId)) return false;
        this.workers.set(workerId, { entryTime: null, totalTime: 0, shifts: [], rates: [[0, compensation]] });
        return true;
    }

    register(workerId: string, timestamp: number): string | null {
        const worker = this.workers.get(workerId);
        if (!worker) return null;
        if (worker.entryTime === null) {
            worker.entryTime = timestamp;
        } else {
            worker.shifts.push([worker.entryTime, timestamp]);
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

    promote(workerId: string, timestamp: number, newPosition: string, newCompensation: number): boolean | null {
        const worker = this.workers.get(workerId);
        if (!worker) return null;
        // Mid-shift: close the shift at the old rate and reopen it
        if (worker.entryTime !== null) {
            worker.shifts.push([worker.entryTime, timestamp]);
            worker.totalTime += timestamp - worker.entryTime;
            worker.entryTime = timestamp;
        }
        worker.rates.push([timestamp, newCompensation]);
        return true;
    }

    getSalary(workerId: string, start: number, end: number): number | null {
        const worker = this.workers.get(workerId);
        if (!worker) return null;
        let salary = 0;
        for (const [shiftStart, shiftEnd] of worker.shifts) {
            // Split each shift at the rate changes
            worker.rates.forEach(([validFrom, rate], i) => {
                const validTo = worker.rates[i + 1]?.[0] ?? Infinity;
                const from = Math.max(shiftStart, start, validFrom);
                const to = Math.min(shiftEnd, end, validTo);
                if (from >= to) return;
                let extra = 0;
                for (const [a, b] of this.doublePaid) extra += Math.max(0, Math.min(to, b) - Math.max(from, a));
                salary += (to - from + extra) * rate;
            });
        }
        return salary;
    }

    setDoublePaid(start: number, end: number): void {
        const merged: [number, number][] = [];
        for (const [from, to] of [...this.doublePaid, [start, end] as [number, number]].sort((a, b) => a[0] - b[0])) {
            const last = merged.at(-1);
            if (last && from <= last[1]) last[1] = Math.max(last[1], to);
            else merged.push([from, to]);
        }
        this.doublePaid = merged;
    }
}
