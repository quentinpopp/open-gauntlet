class Job(val id: String) {
    var status = "pending"
}

class JobQueue {
    private val jobs = mutableMapOf<String, Job>()
    private val pending = ArrayDeque<Job>()

    fun enqueue(jobId: String, payload: Map<String, Any>): Boolean {
        if (jobId in jobs) return false
        val job = Job(jobId)
        jobs[jobId] = job
        pending.addLast(job)
        return true
    }

    fun dequeue(): String? {
        val job = pending.removeFirstOrNull() ?: return null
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
}
