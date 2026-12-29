// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: add overloads for them,
// and use Integer where a value can be null.

/** Bank account management with transfers and balance tracking. */
class TransactionProcessor {
    /** Create a new account. Returns true if created, false if it already exists. */
    public boolean createAccount(String accountId) {
        throw new UnsupportedOperationException("not implemented");
    }

    public boolean createAccount(String accountId, int initialBalance) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** Add amount to the balance. Returns the new balance, or null if not found. */
    public Integer deposit(String accountId, int amount) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** True on success, false on insufficient funds, null if an account is not found. */
    public Boolean transfer(String fromId, String toId, int amount) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** Return the current balance, or null if not found. */
    public Integer getBalance(String accountId) {
        throw new UnsupportedOperationException("not implemented");
    }
}
