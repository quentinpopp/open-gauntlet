import java.util.PriorityQueue

class Task(val id: String, val deadline: Int, val priority: Int)

class Scheduler {
    private val tasks = mutableMapOf<String, Task>()
    // May contain stale entries: valid only if it is the current object for its id
    private val heap = PriorityQueue(
        compareBy<Task> { it.deadline }.thenByDescending { it.priority }.thenBy { it.id }
    )

    private fun put(task: Task) {
        tasks[task.id] = task
        heap.add(task)
    }

    private fun top(): Task? {
        while (heap.isNotEmpty() && tasks[heap.peek().id] !== heap.peek()) heap.poll()
        return heap.peek()
    }

    fun schedule(taskId: String, deadline: Int) = scheduleWithPriority(taskId, deadline, 0)

    fun scheduleWithPriority(taskId: String, deadline: Int, priority: Int) {
        if (taskId in tasks) error("already queued")
        put(Task(taskId, deadline, priority))
    }

    fun reschedule(taskId: String, newDeadline: Int) {
        val task = tasks[taskId] ?: error("not queued")
        put(Task(taskId, newDeadline, task.priority))
    }

    fun cancel(taskId: String) {
        tasks.remove(taskId) ?: error("not queued")
    }

    fun processDue(now: Int): List<String> {
        val result = mutableListOf<String>()
        while (true) {
            val task = top()?.takeIf { it.deadline <= now } ?: break
            heap.poll()
            tasks.remove(task.id)
            result.add(task.id)
        }
        return result
    }

    fun pendingCount(): Int = tasks.size

    fun peekNext(): Pair<String, Int>? = top()?.let { it.id to it.deadline }

    fun tasksDueBy(now: Int): Int = tasks.values.count { it.deadline <= now }
}
