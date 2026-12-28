class Worker {
    var entryTime: Int? = null
    var totalTime = 0
}

class PayrollTracker {
    private val workers = mutableMapOf<String, Worker>()

    fun addWorker(workerId: String, position: String, compensation: Int): Boolean {
        if (workerId in workers) return false
        workers[workerId] = Worker()
        return true
    }

    fun register(workerId: String, timestamp: Int): String? {
        val worker = workers[workerId] ?: return null
        val entry = worker.entryTime
        if (entry == null) {
            worker.entryTime = timestamp
        } else {
            worker.totalTime += timestamp - entry
            worker.entryTime = null
        }
        return "registered"
    }

    fun getTotal(workerId: String): Int? = workers[workerId]?.totalTime

    fun topWorkers(n: Int): List<String> =
        workers.entries
            .sortedWith(compareByDescending<Map.Entry<String, Worker>> { it.value.totalTime }.thenBy { it.key })
            .take(n)
            .map { "${it.key}(${it.value.totalTime})" }
}
