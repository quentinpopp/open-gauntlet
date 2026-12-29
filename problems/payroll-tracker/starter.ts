// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: make them optional.

/** Track worker check-in and check-out times. */
class PayrollTracker {
    /** Register a new worker. Returns false if the worker already exists. */
    addWorker(workerId: string, position: string, compensation: number): boolean {
        throw new TypeError("not implemented");
    }

    /** Record an entry or exit. Returns "registered", or null if not found. */
    register(workerId: string, timestamp: number): string | null {
        throw new TypeError("not implemented");
    }

    /** Total time in the office, or null if not found. */
    getTotal(workerId: string): number | null {
        throw new TypeError("not implemented");
    }
}
