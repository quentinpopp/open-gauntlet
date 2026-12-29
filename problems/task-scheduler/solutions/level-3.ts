interface Task {
    id: string;
    deadline: number;
    priority: number;
}

// Deadline first, then higher priority, then id
function before(a: Task, b: Task): boolean {
    if (a.deadline !== b.deadline) return a.deadline < b.deadline;
    if (a.priority !== b.priority) return a.priority > b.priority;
    return a.id < b.id;
}

class Scheduler {
    private tasks = new Map<string, Task>();
    private heap: Task[] = []; // may contain entries of cancelled or moved tasks

    private push(task: Task) {
        const heap = this.heap;
        let i = heap.push(task) - 1;
        while (i > 0) {
            const parent = (i - 1) >> 1;
            if (!before(heap[i], heap[parent])) break;
            [heap[i], heap[parent]] = [heap[parent], heap[i]];
            i = parent;
        }
    }

    private pop() {
        const heap = this.heap;
        const last = heap.pop()!;
        if (heap.length === 0) return;
        heap[0] = last;
        let i = 0;
        for (;;) {
            let best = i;
            for (const child of [2 * i + 1, 2 * i + 2]) {
                if (child < heap.length && before(heap[child], heap[best])) best = child;
            }
            if (best === i) return;
            [heap[i], heap[best]] = [heap[best], heap[i]];
            i = best;
        }
    }

    // Lazy deletion: drop entries that are no longer their task's current one
    private top(): Task | null {
        while (this.heap.length > 0) {
            const task = this.heap[0];
            if (this.tasks.get(task.id) === task) return task;
            this.pop();
        }
        return null;
    }

    private put(task: Task) {
        this.tasks.set(task.id, task);
        this.push(task);
    }

    private add(id: string, deadline: number, priority: number) {
        if (this.tasks.has(id)) throw new Error("already queued");
        this.put({ id, deadline, priority });
    }

    schedule(taskId: string, deadline: number): void {
        this.add(taskId, deadline, 0);
    }

    processDue(now: number): string[] {
        const result: string[] = [];
        for (let task = this.top(); task && task.deadline <= now; task = this.top()) {
            this.pop();
            this.tasks.delete(task.id);
            result.push(task.id);
        }
        return result;
    }

    pendingCount(): number {
        return this.tasks.size;
    }

    private queued(taskId: string): Task {
        const task = this.tasks.get(taskId);
        if (!task) throw new Error("not queued");
        return task;
    }

    cancel(taskId: string): void {
        this.queued(taskId);
        this.tasks.delete(taskId);
    }

    peekNext(): [string, number] | null {
        const task = this.top();
        return task ? [task.id, task.deadline] : null;
    }

    tasksDueBy(now: number): number {
        return [...this.tasks.values()].filter((task) => task.deadline <= now).length;
    }

    reschedule(taskId: string, newDeadline: number): void {
        this.put({ id: taskId, deadline: newDeadline, priority: this.queued(taskId).priority });
    }

    scheduleWithPriority(taskId: string, deadline: number, priority: number): void {
        this.add(taskId, deadline, priority);
    }
}
