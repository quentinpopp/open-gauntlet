// Method names and types must match: the tests call them directly.
// Throw a RuntimeException where the level says RuntimeError (error("...") does).

/** Load Balancer */
class LoadBalancer {
    // ---- Level 1 ----
    fun addServer(serverId: String, capacity: Int) {
        TODO()
    }

    fun removeServer(serverId: String) {
        TODO()
    }

    fun route(requestId: String): String? {
        TODO()
    }

    fun complete(requestId: String) {
        TODO()
    }

    // ---- Level 2 ----
    fun stats(serverId: String): Map<String, Int> {
        TODO()
    }

    fun topServers(n: Int): List<String> {
        TODO()
    }

    // ---- Level 3 ----
    fun routeAt(timestamp: Int, requestId: String, ttl: Int? = null): String? {
        TODO()
    }

    fun completeAt(timestamp: Int, requestId: String) {
        TODO()
    }

    fun statsAt(timestamp: Int, serverId: String): Map<String, Int> {
        TODO()
    }

    fun topServersAt(timestamp: Int, n: Int): List<String> {
        TODO()
    }

    // ---- Level 4 ----
    fun snapshot(timestamp: Int): String {
        TODO()
    }

    fun restore(snapshotId: String) {
        TODO()
    }
}
