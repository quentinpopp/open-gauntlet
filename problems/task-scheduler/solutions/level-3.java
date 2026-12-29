import java.util.*;

class Scheduler {
    private record Task(String id, int deadline, int priority) {}

    private final Map<String, Task> tasks = new HashMap<>();
    // Ordered by deadline, then higher priority, then id
    private final TreeSet<Task> queue = new TreeSet<>(
        Comparator.comparingInt(Task::deadline)
            .thenComparing(Comparator.comparingInt(Task::priority).reversed())
            .thenComparing(Task::id));

    private void put(Task task) {
        tasks.put(task.id(), task);
        queue.add(task);
    }

    private void add(String taskId, int deadline, int priority) {
        if (tasks.containsKey(taskId)) throw new IllegalStateException("already queued");
        put(new Task(taskId, deadline, priority));
    }

    public void schedule(String taskId, int deadline) {
        add(taskId, deadline, 0);
    }

    public List<String> processDue(int now) {
        List<String> result = new ArrayList<>();
        while (!queue.isEmpty() && queue.first().deadline() <= now) {
            Task task = queue.pollFirst();
            tasks.remove(task.id());
            result.add(task.id());
        }
        return result;
    }

    public int pendingCount() {
        return tasks.size();
    }

    private Task remove(String taskId) {
        Task task = tasks.remove(taskId);
        if (task == null) throw new IllegalStateException("not queued");
        queue.remove(task);
        return task;
    }

    public void cancel(String taskId) {
        remove(taskId);
    }

    // (id, deadline), or null if nothing is queued
    public List<Object> peekNext() {
        return queue.isEmpty() ? null : List.of(queue.first().id(), queue.first().deadline());
    }

    public int tasksDueBy(int now) {
        return (int) tasks.values().stream().filter(task -> task.deadline() <= now).count();
    }

    public void reschedule(String taskId, int newDeadline) {
        Task task = remove(taskId);
        put(new Task(taskId, newDeadline, task.priority()));
    }

    public void scheduleWithPriority(String taskId, int deadline, int priority) {
        add(taskId, deadline, priority);
    }
}
