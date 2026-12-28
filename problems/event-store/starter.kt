// Test cases use snake_case names (see the level description); both
// add_file and addFile style method names are accepted.
// Later levels may add arguments: give new parameters default values.

/** An append-only event log with state projection (last write wins per key). */
class EventStore {
    /** Append an event to a stream. Returns the 0-indexed position. */
    fun append(streamId: String, eventType: String, data: Map<String, Any>): Int {
        TODO()
    }

    /** All events in order, each a map with keys "position", "event_type" and "data". */
    fun getEvents(streamId: String): List<Map<String, Any>> {
        TODO()
    }

    /** Derive current state by merging all event data maps in order. */
    fun getCurrentState(streamId: String): Map<String, Any> {
        TODO()
    }

    /** Return a sorted list of all stream IDs. */
    fun listStreams(): List<String> {
        TODO()
    }
}
