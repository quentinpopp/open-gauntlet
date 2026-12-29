// Method names and types must match: the tests call them directly.
// Throw an Error where the level says RuntimeError.
// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: make them optional.

/** Task Scheduler */
class Scheduler {
    // ---- Level 1 ----
    schedule(taskId: string, deadline: number): void {
        throw new TypeError("not implemented");
    }

    processDue(now: number): string[] {
        throw new TypeError("not implemented");
    }

    pendingCount(): number {
        throw new TypeError("not implemented");
    }

    // ---- Level 2 ----
    cancel(taskId: string): void {
        throw new TypeError("not implemented");
    }

    peekNext(): [string, number] | null {
        throw new TypeError("not implemented");
    }

    tasksDueBy(now: number): number {
        throw new TypeError("not implemented");
    }

    // ---- Level 3 ----
    reschedule(taskId: string, newDeadline: number): void {
        throw new TypeError("not implemented");
    }

    scheduleWithPriority(taskId: string, deadline: number, priority: number): void {
        throw new TypeError("not implemented");
    }
}
