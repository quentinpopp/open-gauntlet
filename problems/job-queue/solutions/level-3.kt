class Job(val id: String, val order: Int, val priority: Int) {
    var status = "pending"
    var attempts = 0
    var retryAt = 0
}

class JobQueue {
    private val jobs = mutableMapOf<String, Job>()
    private var order = 0
    private var maxAttempts = 3
    private var baseBackoff = 5
    // Highest priority first, then first in, first out
    private val pending = sortedSetOf(compareByDescending<Job> { it.priority }.thenBy { it.order })

    fun enqueue(jobId: String, payload: Map<String, Any>, priority: Int = 0): Boolean {
        if (jobId in jobs) return false
        val job = Job(jobId, order++, priority)
        jobs[jobId] = job
        pending.add(job)
        return true
    }

    fun dequeue(): String? {
        val job = pending.pollFirst() ?: return null
        job.status = "running"
        return job.id
    }

    private fun running(jobId: String): Job? = jobs[jobId]?.takeIf { it.status == "running" }

    fun complete(jobId: String): Boolean {
        val job = running(jobId) ?: return false
        job.status = "completed"
        return true
    }

    fun fail(jobId: String): Boolean {
        val job = running(jobId) ?: return false
        job.attempts++
        if (job.attempts >= maxAttempts) {
            job.status = "dead_letter"
        } else {
            job.status = "retrying"
            job.retryAt += baseBackoff * (1 shl (job.attempts - 1)) // exponential backoff
        }
        return true
    }

    fun getStatus(jobId: String): String = jobs[jobId]?.status ?: "not_found"

    fun peek(n: Int): List<String> = pending.take(n).map { it.id }

    fun queueLength(): Int = pending.size

    fun configure(attempts: Int, backoff: Int) {
        maxAttempts = attempts
        baseBackoff = backoff
    }

    private fun requeue(due: List<Job>): List<String> {
        val sorted = due.sortedBy { it.id }
        for (job in sorted) {
            job.status = "pending"
            pending.add(job)
        }
        return sorted.map { it.id }
    }

    fun processRetries(timestamp: Int): List<String> =
        requeue(jobs.values.filter { it.status == "retrying" && it.retryAt <= timestamp })

    fun getDeadLetter(): List<List<Any>> =
        jobs.values.filter { it.status == "dead_letter" }.sortedBy { it.id }.map { listOf(it.id, it.attempts) }
}
