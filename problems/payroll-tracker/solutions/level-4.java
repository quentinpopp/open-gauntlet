import java.util.*;

class PayrollTracker {
    private record Shift(int start, int end) {}

    private record Rate(int validFrom, int rate) {}

    private record Period(int start, int end) {}

    private List<Period> doublePaid = new ArrayList<>(); // sorted, non-overlapping

    private static class Worker {
        Integer entryTime;
        int totalTime;
        final List<Shift> shifts = new ArrayList<>();
        final List<Rate> rates = new ArrayList<>();
    }

    private final Map<String, Worker> workers = new HashMap<>();

    public boolean addWorker(String workerId, String position, int compensation) {
        if (workers.containsKey(workerId)) return false;
        Worker worker = new Worker();
        worker.rates.add(new Rate(0, compensation));
        workers.put(workerId, worker);
        return true;
    }

    public String register(String workerId, int timestamp) {
        Worker worker = workers.get(workerId);
        if (worker == null) return null;
        if (worker.entryTime == null) {
            worker.entryTime = timestamp;
        } else {
            worker.shifts.add(new Shift(worker.entryTime, timestamp));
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

    public Boolean promote(String workerId, int timestamp, String newPosition, int newCompensation) {
        Worker worker = workers.get(workerId);
        if (worker == null) return null;
        // Mid-shift: close the shift at the old rate and reopen it
        if (worker.entryTime != null) {
            worker.shifts.add(new Shift(worker.entryTime, timestamp));
            worker.totalTime += timestamp - worker.entryTime;
            worker.entryTime = timestamp;
        }
        worker.rates.add(new Rate(timestamp, newCompensation));
        return true;
    }

    public Integer getSalary(String workerId, int start, int end) {
        Worker worker = workers.get(workerId);
        if (worker == null) return null;
        int salary = 0;
        for (Shift shift : worker.shifts) {
            // Split each shift at the rate changes
            for (int i = 0; i < worker.rates.size(); i++) {
                Rate change = worker.rates.get(i);
                int validTo = i + 1 < worker.rates.size() ? worker.rates.get(i + 1).validFrom() : Integer.MAX_VALUE;
                int from = Math.max(Math.max(shift.start(), start), change.validFrom());
                int to = Math.min(Math.min(shift.end(), end), validTo);
                if (from >= to) continue;
                int extra = 0;
                for (Period period : doublePaid) {
                    extra += Math.max(0, Math.min(to, period.end()) - Math.max(from, period.start()));
                }
                salary += (to - from + extra) * change.rate();
            }
        }
        return salary;
    }

    public void setDoublePaid(int start, int end) {
        List<Period> all = new ArrayList<>(doublePaid);
        all.add(new Period(start, end));
        all.sort(Comparator.comparingInt(Period::start));
        List<Period> merged = new ArrayList<>();
        for (Period period : all) {
            Period last = merged.isEmpty() ? null : merged.get(merged.size() - 1);
            if (last != null && period.start() <= last.end()) {
                merged.set(merged.size() - 1, new Period(last.start(), Math.max(last.end(), period.end())));
            } else {
                merged.add(period);
            }
        }
        doublePaid = merged;
    }
}
