class Worker(compensation: Int) {
    var entryTime: Int? = null
    var totalTime = 0
    val shifts = mutableListOf<Pair<Int, Int>>()     // (start, end)
    val rates = mutableListOf(0 to compensation)     // (valid from, rate)
}

class PayrollTracker {
    private val workers = mutableMapOf<String, Worker>()
    private var doublePaid = listOf<Pair<Int, Int>>() // sorted, non-overlapping

    fun addWorker(workerId: String, position: String, compensation: Int): Boolean {
        if (workerId in workers) return false
        workers[workerId] = Worker(compensation)
        return true
    }

    fun register(workerId: String, timestamp: Int): String? {
        val worker = workers[workerId] ?: return null
        val entry = worker.entryTime
        if (entry == null) {
            worker.entryTime = timestamp
        } else {
            worker.shifts.add(entry to timestamp)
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

    fun promote(workerId: String, timestamp: Int, newPosition: String, newCompensation: Int): Boolean? {
        val worker = workers[workerId] ?: return null
        // Mid-shift: close the shift at the old rate and reopen it
        worker.entryTime?.let {
            worker.shifts.add(it to timestamp)
            worker.totalTime += timestamp - it
            worker.entryTime = timestamp
        }
        worker.rates.add(timestamp to newCompensation)
        return true
    }

    fun getSalary(workerId: String, start: Int, end: Int): Int? {
        val worker = workers[workerId] ?: return null
        var salary = 0
        for ((shiftStart, shiftEnd) in worker.shifts) {
            // Split each shift at the rate changes
            for ((i, change) in worker.rates.withIndex()) {
                val (validFrom, rate) = change
                val validTo = worker.rates.getOrNull(i + 1)?.first ?: Int.MAX_VALUE
                val from = maxOf(shiftStart, start, validFrom)
                val to = minOf(shiftEnd, end, validTo)
                if (from >= to) continue
                val extra = doublePaid.sumOf { maxOf(0, minOf(to, it.second) - maxOf(from, it.first)) }
                salary += (to - from + extra) * rate
            }
        }
        return salary
    }

    fun setDoublePaid(start: Int, end: Int) {
        val merged = mutableListOf<Pair<Int, Int>>()
        for ((from, to) in (doublePaid + (start to end)).sortedBy { it.first }) {
            val last = merged.lastOrNull()
            if (last != null && from <= last.second) {
                merged[merged.lastIndex] = last.first to maxOf(last.second, to)
            } else {
                merged.add(from to to)
            }
        }
        doublePaid = merged
    }
}
