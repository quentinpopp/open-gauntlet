type Data = Record<string, unknown>;

interface StoredEvent {
    position: number;
    event_type: string;
    data: Data;
}

class EventStore {
    private streams = new Map<string, StoredEvent[]>();
    private snapshots = new Map<string, { version: number; state: Data }[]>();
    private aggregates = new Map<string, string[]>(); // name -> streamIds

    private events(streamId: string): StoredEvent[] {
        return this.streams.get(streamId) ?? [];
    }

    private merge(events: StoredEvent[]): Data {
        return events.reduce((state: Data, event) => Object.assign(state, event.data), {});
    }

    append(streamId: string, eventType: string, data: Data): number {
        const stream = this.events(streamId);
        this.streams.set(streamId, stream);
        stream.push({ position: stream.length, event_type: eventType, data });
        return stream.length - 1;
    }

    getEvents(streamId: string): StoredEvent[] {
        return this.events(streamId);
    }

    getCurrentState(streamId: string): Data {
        return this.getStateAt(streamId, this.events(streamId).length - 1);
    }

    listStreams(): string[] {
        return [...this.streams.keys()].sort();
    }

    getEventsFrom(streamId: string, fromPosition: number): StoredEvent[] {
        return this.events(streamId).slice(fromPosition);
    }

    // Start from the newest usable snapshot and replay only the events after it
    getStateAt(streamId: string, version: number): Data {
        const usable = (this.snapshots.get(streamId) ?? []).filter((s) => s.version <= version);
        const start = usable.at(-1) ?? { version: -1, state: {} };
        const newer = this.events(streamId).slice(0, version + 1).slice(start.version + 1);
        return { ...start.state, ...this.merge(newer) };
    }

    countEvents(streamId: string): number {
        return this.events(streamId).length;
    }

    getEvent(streamId: string, position: number): StoredEvent | null {
        return this.events(streamId)[position] ?? null;
    }

    createSnapshot(streamId: string): number | null {
        if (!this.streams.has(streamId)) return null;
        const version = this.events(streamId).length - 1;
        const snapshots = this.snapshots.get(streamId) ?? [];
        snapshots.push({ version, state: this.merge(this.events(streamId)) });
        this.snapshots.set(streamId, snapshots);
        return version;
    }

    createAggregate(name: string, streamIds: string[]): boolean {
        if (this.aggregates.has(name)) return false;
        this.aggregates.set(name, [...streamIds]);
        return true;
    }

    getAggregate(name: string): Data | null {
        const streamIds = this.aggregates.get(name);
        if (!streamIds) return null;
        return this.merge([...streamIds].sort().flatMap((id) => this.events(id)));
    }

    getEventCountByType(eventType: string): number {
        return [...this.streams.values()].flat().filter((e) => e.event_type === eventType).length;
    }

    replayFrom(streamId: string, fromPosition: number): StoredEvent[] | null {
        return this.streams.get(streamId)?.slice(fromPosition) ?? null;
    }
}
