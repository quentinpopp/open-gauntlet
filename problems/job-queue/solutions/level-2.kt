class Job(val id: String, val order: Int, val priority: Int) {
    var status = "pending"
}

class JobQueue {
    private val jobs = mutableMapOf<String, Job>()
    private var order = 0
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
        job.status = "failed"
        return true
    }

    fun getStatus(jobId: String): String = jobs[jobId]?.status ?: "not_found"

    fun peek(n: Int): List<String> = pending.take(n).map { it.id }

    fun queueLength(): Int = pending.size

    fun getFailedJobs(): List<String> = jobs.values.filter { it.status == "failed" }.map { it.id }.sorted()
}
