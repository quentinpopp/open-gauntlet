// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: add overloads for them,
// and use Integer where a value can be null.

import java.util.List;
import java.util.Map;

/** An append-only event log with state projection (last write wins per key). */
class EventStore {
    /** Append an event to a stream. Returns the 0-indexed position. */
    public int append(String streamId, String eventType, Map<String, Object> data) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** All events of the stream, ordered by position (keys: position, event_type, data). */
    public List<Map<String, Object>> getEvents(String streamId) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** Merge all event data of the stream in order. */
    public Map<String, Object> getCurrentState(String streamId) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** A sorted list of all stream IDs. */
    public List<String> listStreams() {
        throw new UnsupportedOperationException("not implemented");
    }
}
