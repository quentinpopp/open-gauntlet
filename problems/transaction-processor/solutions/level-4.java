import java.util.*;

class TransactionProcessor {
    private static class Payment {
        final String fromId;
        String toId;
        final int amount;
        final int scheduledAt;
        String status = "pending";

        Payment(String fromId, String toId, int amount, int scheduledAt) {
            this.fromId = fromId;
            this.toId = toId;
            this.amount = amount;
            this.scheduledAt = scheduledAt;
        }
    }

    private final Map<String, Integer> accounts = new HashMap<>(); // id -> balance
    private final Map<String, Integer> spending = new HashMap<>(); // id -> total outgoing
    private final Map<String, Payment> payments = new LinkedHashMap<>(); // keeps creation order
    private record Change(int timestamp, String id, int amount) {}

    private final List<Change> history = new ArrayList<>();
    private final Map<String, String> mergedInto = new HashMap<>();

    public boolean createAccount(String accountId) {
        return createAccount(accountId, 0);
    }

    public boolean createAccount(String accountId, int initialBalance) {
        if (accounts.containsKey(accountId)) return false;
        accounts.put(accountId, initialBalance);
        spending.put(accountId, 0);
        history.add(new Change(0, accountId, initialBalance));
        return true;
    }

    private String resolve(String id) {
        while (mergedInto.containsKey(id)) id = mergedInto.get(id);
        return id;
    }

    // Scheduled payments fire lazily, on the next operation with a timestamp
    private void processDue(Integer timestamp) {
        if (timestamp == null) return;
        List<Payment> due = new ArrayList<>();
        for (Payment p : payments.values()) {
            if (p.status.equals("pending") && p.scheduledAt <= timestamp) due.add(p);
        }
        due.sort(Comparator.comparingInt(p -> p.scheduledAt)); // stable: ties keep creation order
        for (Payment p : due) {
            String from = resolve(p.fromId);
            String to = resolve(p.toId);
            boolean ok = accounts.containsKey(from) && accounts.containsKey(to) && move(from, to, p.amount, timestamp);
            p.status = ok ? "executed" : "failed";
        }
    }

    public Integer deposit(String accountId, int amount) {
        return deposit(accountId, amount, null);
    }

    public Integer deposit(String accountId, int amount, Integer timestamp) {
        processDue(timestamp);
        Integer balance = accounts.get(accountId);
        if (balance == null) return null;
        accounts.put(accountId, balance + amount);
        if (timestamp != null) history.add(new Change(timestamp, accountId, amount));
        return balance + amount;
    }

    public Boolean transfer(String fromId, String toId, int amount) {
        return transfer(fromId, toId, amount, null);
    }

    public Boolean transfer(String fromId, String toId, int amount, Integer timestamp) {
        processDue(timestamp);
        if (!accounts.containsKey(fromId) || !accounts.containsKey(toId)) return null;
        return move(fromId, toId, amount, timestamp);
    }

    private boolean move(String fromId, String toId, int amount, Integer timestamp) {
        if (accounts.get(fromId) < amount) return false;
        accounts.merge(fromId, -amount, Integer::sum);
        accounts.merge(toId, amount, Integer::sum);
        spending.merge(fromId, amount, Integer::sum);
        if (timestamp != null) {
            history.add(new Change(timestamp, fromId, -amount));
            history.add(new Change(timestamp, toId, amount));
        }
        return true;
    }

    public Integer getBalance(String accountId) {
        return accounts.get(accountId);
    }

    public List<String> topSpenders(int n) {
        return spending.entrySet().stream()
            .sorted(Map.Entry.<String, Integer>comparingByValue().reversed()
                .thenComparing(Map.Entry.comparingByKey()))
            .limit(n)
            .map(e -> e.getKey() + "(" + e.getValue() + ")")
            .toList();
    }

    public String schedulePayment(String fromId, String toId, int amount, int scheduledAt) {
        if (!accounts.containsKey(fromId) || !accounts.containsKey(toId)) return null;
        String id = "payment_" + payments.size();
        payments.put(id, new Payment(fromId, toId, amount, scheduledAt));
        return id;
    }

    public boolean cancelPayment(String paymentId) {
        Payment payment = payments.get(paymentId);
        if (payment == null || !payment.status.equals("pending")) return false;
        payment.status = "cancelled";
        return true;
    }

    public Boolean mergeAccounts(String id1, String id2) {
        if (id1.equals(id2)) return false;
        if (!accounts.containsKey(id1) || !accounts.containsKey(id2)) return null;
        accounts.merge(id1, accounts.get(id2), Integer::sum);
        // id2's outgoing payments are cancelled, incoming ones are redirected
        for (Payment p : payments.values()) {
            if (!p.status.equals("pending")) continue;
            if (p.fromId.equals(id2)) p.status = "cancelled";
            if (p.toId.equals(id2)) p.toId = id1;
        }
        accounts.remove(id2);
        spending.remove(id2);
        mergedInto.put(id2, id1);
        return true;
    }

    public Integer getBalanceAt(String accountId, int timeAt) {
        List<Change> entries = history.stream().filter(c -> c.id().equals(accountId)).toList();
        if (entries.isEmpty()) return null;
        return entries.stream().filter(c -> c.timestamp() <= timeAt).mapToInt(Change::amount).sum();
    }
}
