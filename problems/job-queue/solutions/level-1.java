import java.util.*;

class JobQueue {
    private static class Job {
        final String id;
        String status = "pending";

        Job(String id) {
            this.id = id;
        }
    }

    private final Map<String, Job> jobs = new HashMap<>();
    private final Deque<Job> pending = new ArrayDeque<>();

    public boolean enqueue(String jobId, Map<String, Object> payload) {
        if (jobs.containsKey(jobId)) return false;
        Job job = new Job(jobId);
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
}
