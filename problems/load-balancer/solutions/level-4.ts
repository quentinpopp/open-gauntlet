interface Server {
    capacity: number;
    load: number;
    handled: number;
}

interface Slot {
    load: number;
    id: string;
}

interface ActiveRequest {
    serverId: string;
    expiry: number | null;
}

const less = (a: Slot, b: Slot) => a.load < b.load || (a.load === b.load && a.id < b.id);

/** Min-heap of (load, server id); entries that no longer match are skipped. */
class Heap {
    private items: Slot[] = [];

    get top(): Slot | undefined {
        return this.items[0];
    }

    push(slot: Slot) {
        const items = this.items;
        let i = items.push(slot) - 1;
        while (i > 0) {
            const parent = (i - 1) >> 1;
            if (!less(items[i], items[parent])) break;
            [items[i], items[parent]] = [items[parent], items[i]];
            i = parent;
        }
    }

    pop() {
        const items = this.items;
        const last = items.pop();
        if (items.length === 0 || !last) return;
        items[0] = last;
        let i = 0;
        for (;;) {
            let best = i;
            for (const child of [2 * i + 1, 2 * i + 2]) {
                if (child < items.length && less(items[child], items[best])) best = child;
            }
            if (best === i) return;
            [items[i], items[best]] = [items[best], items[i]];
            i = best;
        }
    }
}

class LoadBalancer {
    private servers = new Map<string, Server>();
    private active = new Map<string, ActiveRequest>();
    private heap = new Heap();
    private now = 0;
    private snapshots = new Map<string, { servers: Map<string, Server>; active: Map<string, ActiveRequest>; now: number }>();

    private server(id: string): Server {
        const server = this.servers.get(id);
        if (!server) throw new Error("unknown server");
        return server;
    }

    private pick(): string | null {
        for (let slot = this.heap.top; slot; slot = this.heap.top) {
            const server = this.servers.get(slot.id);
            if (server && server.load === slot.load && server.load < server.capacity) return slot.id;
            this.heap.pop();
        }
        return null;
    }

    private changeLoad(id: string, delta: number) {
        const server = this.server(id);
        server.load += delta;
        this.heap.push({ load: server.load, id });
    }

    private assign(requestId: string, expiry: number | null): string | null {
        if (this.active.has(requestId)) throw new Error("already active");
        const id = this.pick();
        if (id === null) return null;
        this.changeLoad(id, 1);
        this.server(id).handled++;
        this.active.set(requestId, { serverId: id, expiry });
        return id;
    }

    addServer(serverId: string, capacity: number): void {
        if (this.servers.has(serverId)) throw new Error("server exists");
        this.servers.set(serverId, { capacity, load: 0, handled: 0 });
        this.heap.push({ load: 0, id: serverId });
    }

    removeServer(serverId: string): void {
        this.server(serverId);
        this.servers.delete(serverId);
        for (const [requestId, request] of this.active) {
            if (request.serverId === serverId) this.active.delete(requestId);
        }
    }

    route(requestId: string): string | null {
        return this.assign(requestId, null);
    }

    complete(requestId: string): void {
        const request = this.active.get(requestId);
        if (!request) throw new Error("not active");
        this.active.delete(requestId);
        this.changeLoad(request.serverId, -1);
    }

    stats(serverId: string): Record<string, number> {
        const server = this.server(serverId);
        return { capacity: server.capacity, current_load: server.load, total_handled: server.handled };
    }

    topServers(n: number): string[] {
        return [...this.servers]
            .sort(([a, x], [b, y]) => y.handled - x.handled || (a < b ? -1 : 1))
            .slice(0, n)
            .map(([id]) => id);
    }

    private advance(timestamp: number) {
        this.now = Math.max(this.now, timestamp);
        for (const [requestId, request] of this.active) {
            if (request.expiry !== null && request.expiry <= this.now) this.complete(requestId);
        }
    }

    routeAt(timestamp: number, requestId: string, ttl?: number): string | null {
        this.advance(timestamp);
        return this.assign(requestId, ttl === undefined ? null : this.now + ttl);
    }

    completeAt(timestamp: number, requestId: string): void {
        this.advance(timestamp);
        this.complete(requestId);
    }

    statsAt(timestamp: number, serverId: string): Record<string, number> {
        this.advance(timestamp);
        return this.stats(serverId);
    }

    topServersAt(timestamp: number, n: number): string[] {
        this.advance(timestamp);
        return this.topServers(n);
    }

    snapshot(timestamp: number): string {
        this.advance(timestamp);
        const id = `snap_${this.snapshots.size + 1}`;
        this.snapshots.set(id, structuredClone({ servers: this.servers, active: this.active, now: this.now }));
        return id;
    }

    restore(snapshotId: string): void {
        const snapshot = this.snapshots.get(snapshotId);
        if (!snapshot) throw new Error("unknown snapshot");
        ({ servers: this.servers, active: this.active, now: this.now } = structuredClone(snapshot));
        this.heap = new Heap();
        for (const [id, server] of this.servers) this.heap.push({ load: server.load, id });
    }
}
