class EventStore {
    private val streams = mutableMapOf<String, MutableList<Map<String, Any>>>()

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

    fun getCurrentState(streamId: String) = merge(events(streamId))

    fun listStreams(): List<String> = streams.keys.sorted()
}
