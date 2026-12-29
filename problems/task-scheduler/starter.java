// Method names and types must match: the tests call them directly.
// Throw a RuntimeException (IllegalStateException is fine) where the level says RuntimeError.
// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: add overloads for them,
// and use Integer where a value can be null.

import java.util.List;

/** Task Scheduler */
class Scheduler {
    // ---- Level 1 ----
    public void schedule(String taskId, int deadline) {
        throw new UnsupportedOperationException("not implemented");
    }

    public List<String> processDue(int now) {
        throw new UnsupportedOperationException("not implemented");
    }

    public int pendingCount() {
        throw new UnsupportedOperationException("not implemented");
    }

    // ---- Level 2 ----
    public void cancel(String taskId) {
        throw new UnsupportedOperationException("not implemented");
    }

    public List<Object> peekNext() {
        throw new UnsupportedOperationException("not implemented");
    }

    public int tasksDueBy(int now) {
        throw new UnsupportedOperationException("not implemented");
    }

    // ---- Level 3 ----
    public void reschedule(String taskId, int newDeadline) {
        throw new UnsupportedOperationException("not implemented");
    }

    public void scheduleWithPriority(String taskId, int deadline, int priority) {
        throw new UnsupportedOperationException("not implemented");
    }
}
