class EventStore {
    private val streams = mutableMapOf<String, MutableList<Map<String, Any>>>()
    // streamId -> list of (version, state at that version)
    private val snapshots = mutableMapOf<String, MutableList<Pair<Int, Map<String, Any>>>>()
    private val aggregates = mutableMapOf<String, List<String>>() // name -> streamIds

    private fun events(streamId: String): List<Map<String, Any>> = streams[streamId].orEmpty()

    @Suppress("UNCHECKED_CAST")
    private fun merge(events: List<Map<String, Any>>): Map<String, Any> =
        events.fold(emptyMap()) { state, event -> state + event["data"] as Map<String, Any> }

    fun append(streamId: String, eventType: String, data: Map<String, Any>): Int {
        val stream = streams.getOrPut(streamId) { mutableListOf() }
        stream.add(mapOf("position" to stream.size, "event_type" to eventType, "data" to data))
        return stream.lastIndex
    }

    fun getEvents(streamId: String) = events(streamId)

    fun getCurrentState(streamId: String) = getStateAt(streamId, events(streamId).lastIndex)

    fun listStreams(): List<String> = streams.keys.sorted()

    fun getEventsFrom(streamId: String, fromPosition: Int) = events(streamId).drop(fromPosition)

    // Start from the newest usable snapshot and replay only the events after it
    fun getStateAt(streamId: String, version: Int): Map<String, Any> {
        val (start, state) = snapshots[streamId]?.lastOrNull { it.first <= version } ?: (-1 to emptyMap())
        return state + merge(events(streamId).take(version + 1).drop(start + 1))
    }

    fun countEvents(streamId: String): Int = events(streamId).size

    fun getEvent(streamId: String, position: Int) = events(streamId).getOrNull(position)

    fun createSnapshot(streamId: String): Int? {
        if (streamId !in streams) return null
        val version = events(streamId).lastIndex
        snapshots.getOrPut(streamId) { mutableListOf() }.add(version to merge(events(streamId)))
        return version
    }

    fun createAggregate(name: String, streamIds: List<String>): Boolean {
        if (name in aggregates) return false
        aggregates[name] = streamIds
        return true
    }

    fun getAggregate(name: String): Map<String, Any>? {
        val streamIds = aggregates[name] ?: return null
        return merge(streamIds.sorted().flatMap { events(it) })
    }

    fun getEventCountByType(eventType: String): Int =
        streams.values.sumOf { stream -> stream.count { it["event_type"] == eventType } }

    fun replayFrom(streamId: String, fromPosition: Int) = streams[streamId]?.drop(fromPosition)
}
