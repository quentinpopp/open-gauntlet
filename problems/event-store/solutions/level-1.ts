type Data = Record<string, unknown>;

interface StoredEvent {
    position: number;
    event_type: string;
    data: Data;
}

class EventStore {
    private streams = new Map<string, StoredEvent[]>();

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
        return this.merge(this.events(streamId));
    }

    listStreams(): string[] {
        return [...this.streams.keys()].sort();
    }
}
