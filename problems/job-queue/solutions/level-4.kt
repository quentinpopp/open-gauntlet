class Job(val id: String, val order: Int, val priority: Int) {
    var status = "pending"
    var attempts = 0
    var retryAt = 0
    var dequeuedAt = 0
    var timeout: Int? = null
}

class JobQueue {
    private val jobs = mutableMapOf<String, Job>()
    private var order = 0
    private var maxAttempts = 3
    private var baseBackoff = 5
    private var now = 0 // timestamp of the last checkTimeouts call
    // Highest priority first, then first in, first out
    private val pending = sortedSetOf(compareByDescending<Job> { it.priority }.thenBy { it.order })

    fun enqueue(jobId: String, payload: Map<String, Any>, priority: Int = 0): Boolean {
        if (jobId in jobs) return false
        val job = Job(jobId, order++, priority)
        jobs[jobId] = job
        pending.add(job)
        return true
    }

    fun dequeue(visibilityTimeout: Int? = null): String? {
        val job = pending.pollFirst() ?: return null
        job.status = "running"
        job.dequeuedAt = now
        job.timeout = visibilityTimeout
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

    fun checkTimeouts(timestamp: Int): List<String> {
        now = timestamp
        return requeue(jobs.values.filter { job ->
            val timeout = job.timeout
            job.status == "running" && timeout != null && timestamp >= job.dequeuedAt + timeout
        })
    }

    fun extendVisibility(jobId: String, additionalSeconds: Int): Boolean {
        val job = running(jobId) ?: return false
        job.timeout = (job.timeout ?: return false) + additionalSeconds
        return true
    }

    fun getRunningJobs(): List<List<Any?>> =
        jobs.values.filter { it.status == "running" }.sortedBy { it.id }.map { job ->
            listOf(job.id, job.timeout?.let { job.dequeuedAt + it - now })
        }
}
