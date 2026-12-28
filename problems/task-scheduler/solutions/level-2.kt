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

    fun cancel(taskId: String) {
        tasks.remove(taskId) ?: error("not queued")
    }

    fun peekNext(): Pair<String, Int>? =
        tasks.entries.minWithOrNull(compareBy<Map.Entry<String, Int>> { it.value }.thenBy { it.key })
            ?.let { it.key to it.value }

    fun tasksDueBy(now: Int): Int = tasks.values.count { it <= now }
}
