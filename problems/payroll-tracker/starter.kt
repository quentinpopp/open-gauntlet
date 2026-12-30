// Later levels may add arguments: give new parameters default values.

/** Track worker check-in/check-out times and compute hours worked. */
class PayrollTracker {
    /** Register a new worker. Returns true if added, false if already existing. */
    fun addWorker(workerId: String, position: String, compensation: Int): Boolean {
        TODO()
    }

    /** Record an entry/exit event. Returns "registered", or null if not found. */
    fun register(workerId: String, timestamp: Int): String? {
        TODO()
    }

    /** Return the total time in office, or null if not found. */
    fun getTotal(workerId: String): Int? {
        TODO()
    }
}
