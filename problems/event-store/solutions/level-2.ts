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
        return this.getStateAt(streamId, this.events(streamId).length - 1);
    }

    listStreams(): string[] {
        return [...this.streams.keys()].sort();
    }

    getEventsFrom(streamId: string, fromPosition: number): StoredEvent[] {
        return this.events(streamId).slice(fromPosition);
    }

    getStateAt(streamId: string, version: number): Data {
        return this.merge(this.events(streamId).slice(0, version + 1));
    }

    countEvents(streamId: string): number {
        return this.events(streamId).length;
    }

    getEvent(streamId: string, position: number): StoredEvent | null {
        return this.events(streamId)[position] ?? null;
    }
}
