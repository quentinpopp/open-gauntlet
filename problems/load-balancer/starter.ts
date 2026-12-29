// Method names and types must match: the tests call them directly.
// Throw an Error where the level says RuntimeError.
// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: make them optional.

/** Load Balancer */
class LoadBalancer {
    // ---- Level 1 ----
    addServer(serverId: string, capacity: number): void {
        throw new TypeError("not implemented");
    }

    removeServer(serverId: string): void {
        throw new TypeError("not implemented");
    }

    route(requestId: string): string | null {
        throw new TypeError("not implemented");
    }

    complete(requestId: string): void {
        throw new TypeError("not implemented");
    }

    // ---- Level 2 ----
    stats(serverId: string): Record<string, number> {
        throw new TypeError("not implemented");
    }

    topServers(n: number): string[] {
        throw new TypeError("not implemented");
    }

    // ---- Level 3 ----
    routeAt(timestamp: number, requestId: string, ttl?: number): string | null {
        throw new TypeError("not implemented");
    }

    completeAt(timestamp: number, requestId: string): void {
        throw new TypeError("not implemented");
    }

    statsAt(timestamp: number, serverId: string): Record<string, number> {
        throw new TypeError("not implemented");
    }

    topServersAt(timestamp: number, n: number): string[] {
        throw new TypeError("not implemented");
    }

    // ---- Level 4 ----
    snapshot(timestamp: number): string {
        throw new TypeError("not implemented");
    }

    restore(snapshotId: string): void {
        throw new TypeError("not implemented");
    }
}
