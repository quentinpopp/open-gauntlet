// Method names and types must match: the tests call them directly.
// Throw a RuntimeException (IllegalStateException is fine) where the level says RuntimeError.
// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: add overloads for them,
// and use Integer where a value can be null.

import java.util.List;
import java.util.Map;

/** Load Balancer */
class LoadBalancer {
    // ---- Level 1 ----
    public void addServer(String serverId, int capacity) {
        throw new UnsupportedOperationException("not implemented");
    }

    public void removeServer(String serverId) {
        throw new UnsupportedOperationException("not implemented");
    }

    public String route(String requestId) {
        throw new UnsupportedOperationException("not implemented");
    }

    public void complete(String requestId) {
        throw new UnsupportedOperationException("not implemented");
    }

    // ---- Level 2 ----
    public Map<String, Integer> stats(String serverId) {
        throw new UnsupportedOperationException("not implemented");
    }

    public List<String> topServers(int n) {
        throw new UnsupportedOperationException("not implemented");
    }

    // ---- Level 3 ----
    public String routeAt(int timestamp, String requestId) {
        throw new UnsupportedOperationException("not implemented");
    }

    public String routeAt(int timestamp, String requestId, Integer ttl) {
        throw new UnsupportedOperationException("not implemented");
    }

    public void completeAt(int timestamp, String requestId) {
        throw new UnsupportedOperationException("not implemented");
    }

    public Map<String, Integer> statsAt(int timestamp, String serverId) {
        throw new UnsupportedOperationException("not implemented");
    }

    public List<String> topServersAt(int timestamp, int n) {
        throw new UnsupportedOperationException("not implemented");
    }

    // ---- Level 4 ----
    public String snapshot(int timestamp) {
        throw new UnsupportedOperationException("not implemented");
    }

    public void restore(String snapshotId) {
        throw new UnsupportedOperationException("not implemented");
    }
}
