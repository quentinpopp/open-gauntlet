import java.util.*;

class TransactionProcessor {
    private final Map<String, Integer> accounts = new HashMap<>(); // id -> balance

    public boolean createAccount(String accountId) {
        return createAccount(accountId, 0);
    }

    public boolean createAccount(String accountId, int initialBalance) {
        if (accounts.containsKey(accountId)) return false;
        accounts.put(accountId, initialBalance);
        return true;
    }

    public Integer deposit(String accountId, int amount) {
        return deposit(accountId, amount, null);
    }

    private Integer deposit(String accountId, int amount, Integer timestamp) {
        Integer balance = accounts.get(accountId);
        if (balance == null) return null;
        accounts.put(accountId, balance + amount);
        return balance + amount;
    }

    public Boolean transfer(String fromId, String toId, int amount) {
        return transfer(fromId, toId, amount, null);
    }

    private Boolean transfer(String fromId, String toId, int amount, Integer timestamp) {
        if (!accounts.containsKey(fromId) || !accounts.containsKey(toId)) return null;
        return move(fromId, toId, amount, timestamp);
    }

    private boolean move(String fromId, String toId, int amount, Integer timestamp) {
        if (accounts.get(fromId) < amount) return false;
        accounts.merge(fromId, -amount, Integer::sum);
        accounts.merge(toId, amount, Integer::sum);
        return true;
    }

    public Integer getBalance(String accountId) {
        return accounts.get(accountId);
    }
}
