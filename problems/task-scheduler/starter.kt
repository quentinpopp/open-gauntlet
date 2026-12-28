// Method names and types must match: the tests call them directly.
// Throw a RuntimeException where the level says RuntimeError (error("...") does).

/** Task Scheduler */
class Scheduler {
    // ---- Level 1 ----
    fun schedule(taskId: String, deadline: Int) {
        TODO()
    }

    fun processDue(now: Int): List<String> {
        TODO()
    }

    fun pendingCount(): Int {
        TODO()
    }

    // ---- Level 2 ----
    fun cancel(taskId: String) {
        TODO()
    }

    fun peekNext(): Pair<String, Int>? {
        TODO()
    }

    fun tasksDueBy(now: Int): Int {
        TODO()
    }

    // ---- Level 3 ----
    fun reschedule(taskId: String, newDeadline: Int) {
        TODO()
    }

    fun scheduleWithPriority(taskId: String, deadline: Int, priority: Int) {
        TODO()
    }
}
