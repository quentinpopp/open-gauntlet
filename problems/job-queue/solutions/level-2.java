import java.util.*;

class JobQueue {
    private static class Job {
        final String id;
        String status = "pending";
        final int order;
        final int priority;

        Job(String id, int order, int priority) {
            this.id = id;
            this.order = order;
            this.priority = priority;
        }
    }

    private final Map<String, Job> jobs = new HashMap<>();
    private int order;
    // Highest priority first, then first in, first out
    private final TreeSet<Job> pending = new TreeSet<>(
        Comparator.<Job>comparingInt(job -> -job.priority).thenComparingInt(job -> job.order));

    public boolean enqueue(String jobId, Map<String, Object> payload) {
        return enqueue(jobId, payload, 0);
    }

    public boolean enqueue(String jobId, Map<String, Object> payload, int priority) {
        if (jobs.containsKey(jobId)) return false;
        Job job = new Job(jobId, order++, priority);
        jobs.put(jobId, job);
        pending.add(job);
        return true;
    }

    public String dequeue() {
        Job job = pending.pollFirst();
        if (job == null) return null;
        job.status = "running";
        return job.id;
    }

    private Job running(String jobId) {
        Job job = jobs.get(jobId);
        return job != null && job.status.equals("running") ? job : null;
    }

    public boolean complete(String jobId) {
        Job job = running(jobId);
        if (job == null) return false;
        job.status = "completed";
        return true;
    }

    public boolean fail(String jobId) {
        Job job = running(jobId);
        if (job == null) return false;
        job.status = "failed";
        return true;
    }

    public String getStatus(String jobId) {
        Job job = jobs.get(jobId);
        return job == null ? "not_found" : job.status;
    }

    public List<String> peek(int n) {
        return pending.stream().limit(n).map(job -> job.id).toList();
    }

    public int queueLength() {
        return pending.size();
    }

    public List<String> getFailedJobs() {
        return jobs.values().stream().filter(job -> job.status.equals("failed")).map(job -> job.id).sorted().toList();
    }
}
