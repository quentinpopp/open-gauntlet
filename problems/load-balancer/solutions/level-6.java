import java.util.*;

class LoadBalancer {
    private static class Server {
        final int capacity;
        int load;
        int handled;

        Server(int capacity) {
            this.capacity = capacity;
        }

        Server copy() {
            Server server = new Server(capacity);
            server.load = load;
            server.handled = handled;
            return server;
        }
    }

    private record Slot(int load, String id) {}

    private record Request(String serverId, Integer expiry) {}

    private Map<String, Server> servers = new HashMap<>();
    private Map<String, Request> active = new HashMap<>();
    // Servers with free capacity, least loaded first
    private final TreeSet<Slot> free = new TreeSet<>(
        Comparator.comparingInt(Slot::load).thenComparing(Slot::id));
    private int now;
    private record Snapshot(Map<String, Server> servers, Map<String, Request> active, int now) {}

    private final Map<String, Snapshot> snapshots = new HashMap<>();

    private void offer(String id) {
        Server server = servers.get(id);
        if (server.load < server.capacity) free.add(new Slot(server.load, id));
    }

    private void changeLoad(String id, int delta) {
        Server server = servers.get(id);
        free.remove(new Slot(server.load, id));
        server.load += delta;
        offer(id);
    }

    private Server server(String id) {
        Server server = servers.get(id);
        if (server == null) throw new IllegalStateException("unknown server");
        return server;
    }

    private String assign(String requestId, Integer expiry) {
        if (active.containsKey(requestId)) throw new IllegalStateException("already active");
        if (free.isEmpty()) return null;
        String id = free.first().id();
        changeLoad(id, 1);
        servers.get(id).handled++;
        active.put(requestId, new Request(id, expiry));
        return id;
    }

    // synchronized: all public methods hold the same lock
    public synchronized void addServer(String serverId, int capacity) {
        if (servers.containsKey(serverId)) throw new IllegalStateException("server exists");
        servers.put(serverId, new Server(capacity));
        offer(serverId);
    }

    public synchronized void removeServer(String serverId) {
        Server server = server(serverId);
        free.remove(new Slot(server.load, serverId));
        servers.remove(serverId);
        active.values().removeIf(request -> request.serverId().equals(serverId));
    }

    public synchronized String route(String requestId) {
        return assign(requestId, null);
    }

    public synchronized void complete(String requestId) {
        Request request = active.remove(requestId);
        if (request == null) throw new IllegalStateException("not active");
        changeLoad(request.serverId(), -1);
    }

    public synchronized Map<String, Integer> stats(String serverId) {
        Server server = server(serverId);
        return Map.of("capacity", server.capacity, "current_load", server.load, "total_handled", server.handled);
    }

    public synchronized List<String> topServers(int n) {
        return servers.keySet().stream()
            .sorted(Comparator.<String>comparingInt(id -> -servers.get(id).handled)
                .thenComparing(Comparator.naturalOrder()))
            .limit(n)
            .toList();
    }

    private void advance(int timestamp) {
        now = Math.max(now, timestamp);
        List<String> expired = active.entrySet().stream()
            .filter(e -> e.getValue().expiry() != null && e.getValue().expiry() <= now)
            .map(Map.Entry::getKey)
            .toList();
        expired.forEach(this::complete);
    }

    public synchronized String routeAt(int timestamp, String requestId) {
        return routeAt(timestamp, requestId, null);
    }

    public synchronized String routeAt(int timestamp, String requestId, Integer ttl) {
        advance(timestamp);
        return assign(requestId, ttl == null ? null : now + ttl);
    }

    public synchronized void completeAt(int timestamp, String requestId) {
        advance(timestamp);
        complete(requestId);
    }

    public synchronized Map<String, Integer> statsAt(int timestamp, String serverId) {
        advance(timestamp);
        return stats(serverId);
    }

    public synchronized List<String> topServersAt(int timestamp, int n) {
        advance(timestamp);
        return topServers(n);
    }

    private Map<String, Server> copy(Map<String, Server> source) {
        Map<String, Server> result = new HashMap<>();
        source.forEach((id, server) -> result.put(id, server.copy()));
        return result;
    }

    public synchronized String snapshot(int timestamp) {
        advance(timestamp);
        String id = "snap_" + (snapshots.size() + 1);
        snapshots.put(id, new Snapshot(copy(servers), new HashMap<>(active), now));
        return id;
    }

    public synchronized void restore(String snapshotId) {
        Snapshot snapshot = snapshots.get(snapshotId);
        if (snapshot == null) throw new IllegalStateException("unknown snapshot");
        servers = copy(snapshot.servers());
        active = new HashMap<>(snapshot.active());
        now = snapshot.now();
        free.clear();
        servers.keySet().forEach(this::offer);
    }
}
