// Test cases use snake_case names (see the level description); both
// add_file and addFile style method names are accepted.
// Later levels may add arguments: give new parameters default values.

/** A FIFO work queue. Jobs go through pending -> running -> completed/failed. */
class JobQueue {
    /** Add a job to the queue. Returns true if added. */
    fun enqueue(jobId: String, payload: Map<String, Any>): Boolean {
        TODO()
    }

    /** Remove and return the oldest pending job, marking it as running. */
    fun dequeue(): String? {
        TODO()
    }

    /** Mark a running job as completed. */
    fun complete(jobId: String): Boolean {
        TODO()
    }

    /** Mark a running job as failed. */
    fun fail(jobId: String): Boolean {
        TODO()
    }

    /** Return pending, running, completed, failed, or not_found. */
    fun getStatus(jobId: String): String {
        TODO()
    }
}
