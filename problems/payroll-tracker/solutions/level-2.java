import java.util.*;

class PayrollTracker {
    private static class Worker {
        Integer entryTime;
        int totalTime;
    }

    private final Map<String, Worker> workers = new HashMap<>();

    public boolean addWorker(String workerId, String position, int compensation) {
        if (workers.containsKey(workerId)) return false;
        Worker worker = new Worker();
        workers.put(workerId, worker);
        return true;
    }

    public String register(String workerId, int timestamp) {
        Worker worker = workers.get(workerId);
        if (worker == null) return null;
        if (worker.entryTime == null) {
            worker.entryTime = timestamp;
        } else {
            worker.totalTime += timestamp - worker.entryTime;
            worker.entryTime = null;
        }
        return "registered";
    }

    public Integer getTotal(String workerId) {
        Worker worker = workers.get(workerId);
        return worker == null ? null : worker.totalTime;
    }

    public List<String> topWorkers(int n) {
        return workers.entrySet().stream()
            .sorted(Comparator.<Map.Entry<String, Worker>>comparingInt(e -> -e.getValue().totalTime)
                .thenComparing(Map.Entry::getKey))
            .limit(n)
            .map(e -> e.getKey() + "(" + e.getValue().totalTime + ")")
            .toList();
    }
}
