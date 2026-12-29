// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: add overloads for them,
// and use Integer where a value can be null.

/** Track worker check-in and check-out times. */
class PayrollTracker {
    /** Register a new worker. Returns false if the worker already exists. */
    public boolean addWorker(String workerId, String position, int compensation) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** Record an entry or exit. Returns "registered", or null if not found. */
    public String register(String workerId, int timestamp) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** Total time in the office, or null if not found. */
    public Integer getTotal(String workerId) {
        throw new UnsupportedOperationException("not implemented");
    }
}
