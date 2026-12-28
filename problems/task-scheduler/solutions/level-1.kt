class Scheduler {
    private val tasks = mutableMapOf<String, Int>() // id -> deadline

    fun schedule(taskId: String, deadline: Int) {
        if (taskId in tasks) error("already queued")
        tasks[taskId] = deadline
    }

    fun processDue(now: Int): List<String> {
        val due = tasks.filterValues { it <= now }.keys
            .sortedWith(compareBy<String> { tasks.getValue(it) }.thenBy { it })
        due.forEach { tasks.remove(it) }
        return due
    }

    fun pendingCount(): Int = tasks.size
}
