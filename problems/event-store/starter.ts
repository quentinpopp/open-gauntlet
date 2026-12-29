// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: make them optional.

/** An append-only event log with state projection (last write wins per key). */
class EventStore {
    /** Append an event to a stream. Returns the 0-indexed position. */
    append(streamId: string, eventType: string, data: Record<string, unknown>): number {
        throw new TypeError("not implemented");
    }

    /** All events of the stream, ordered by position (keys: position, event_type, data). */
    getEvents(streamId: string): Record<string, unknown>[] {
        throw new TypeError("not implemented");
    }

    /** Merge all event data of the stream in order. */
    getCurrentState(streamId: string): Record<string, unknown> {
        throw new TypeError("not implemented");
    }

    /** A sorted list of all stream IDs. */
    listStreams(): string[] {
        throw new TypeError("not implemented");
    }
}
