class Server(val id: String, val capacity: Int, var load: Int = 0, var handled: Int = 0)
class Request(val serverId: String, val expiry: Int?)

class Snapshot(val servers: Map<String, Server>, val active: Map<String, Request>, val time: Int)

class LoadBalancer {
    // Only servers with free capacity. Remove before changing a load, add again afterwards
    private val free = java.util.TreeSet<Server>(compareBy<Server> { it.load }.thenBy { it.id })

    private var servers = mutableMapOf<String, Server>()
    private var active = mutableMapOf<String, Request>()
    private var now = 0
    private val snapshots = mutableMapOf<String, Snapshot>()

    fun addServer(serverId: String, capacity: Int) {
        if (serverId in servers) error("server exists")
        val server = Server(serverId, capacity)
        servers[serverId] = server
        free.add(server)
    }

    fun removeServer(serverId: String) {
        free.remove(servers.remove(serverId) ?: error("unknown server"))
        active.values.removeAll { it.serverId == serverId }
    }

    private fun changeLoad(server: Server, delta: Int) {
        free.remove(server)
        server.load += delta
        if (server.load < server.capacity) free.add(server)
    }

    fun route(requestId: String, ttl: Int? = null): String? {
        if (requestId in active) error("already active")
        val server = free.firstOrNull() ?: return null
        val serverId = server.id
        changeLoad(server, 1)
        server.handled++
        active[requestId] = Request(serverId, ttl?.let { now + it })
        return serverId
    }

    fun complete(requestId: String) {
        val request = active.remove(requestId) ?: error("not active")
        changeLoad(servers.getValue(request.serverId), -1)
    }

    fun stats(serverId: String): Map<String, Int> {
        val server = servers[serverId] ?: error("unknown server")
        return mapOf("capacity" to server.capacity, "current_load" to server.load, "total_handled" to server.handled)
    }

    fun topServers(n: Int): List<String> =
        servers.keys.sortedWith(compareByDescending<String> { servers.getValue(it).handled }.thenBy { it }).take(n)

    private fun advance(timestamp: Int) {
        now = maxOf(now, timestamp)
        val expired = active.filterValues { it.expiry != null && it.expiry <= now }.keys.toList()
        expired.forEach { complete(it) }
    }

    fun routeAt(timestamp: Int, requestId: String, ttl: Int? = null): String? {
        advance(timestamp)
        return route(requestId, ttl)
    }

    fun completeAt(timestamp: Int, requestId: String) {
        advance(timestamp)
        complete(requestId)
    }

    fun statsAt(timestamp: Int, serverId: String): Map<String, Int> {
        advance(timestamp)
        return stats(serverId)
    }

    fun topServersAt(timestamp: Int, n: Int): List<String> {
        advance(timestamp)
        return topServers(n)
    }

    // Servers are mutable, so saving and restoring both need their own copies
    private fun copy(source: Map<String, Server>) =
        source.mapValues { Server(it.key, it.value.capacity, it.value.load, it.value.handled) }.toMutableMap()

    fun snapshot(timestamp: Int): String {
        advance(timestamp)
        val id = "snap_${snapshots.size + 1}"
        snapshots[id] = Snapshot(copy(servers), active.toMap(), now)
        return id
    }

    fun restore(snapshotId: String) {
        val snapshot = snapshots[snapshotId] ?: error("unknown snapshot")
        servers = copy(snapshot.servers)
        free.clear()
        free.addAll(servers.values.filter { it.load < it.capacity })
        active = snapshot.active.toMutableMap()
        now = snapshot.time
    }
}
