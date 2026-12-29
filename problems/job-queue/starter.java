// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: add overloads for them,
// and use Integer where a value can be null.

import java.util.Map;

/** A FIFO work queue. Jobs go from pending to running to completed or failed. */
class JobQueue {
    /** Add a job to the queue. Returns true if added. */
    public boolean enqueue(String jobId, Map<String, Object> payload) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** Take the oldest pending job and mark it as running, or null. */
    public String dequeue() {
        throw new UnsupportedOperationException("not implemented");
    }

    /** Mark a running job as completed. */
    public boolean complete(String jobId) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** Mark a running job as failed. */
    public boolean fail(String jobId) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** pending, running, completed, failed or not_found. */
    public String getStatus(String jobId) {
        throw new UnsupportedOperationException("not implemented");
    }
}
