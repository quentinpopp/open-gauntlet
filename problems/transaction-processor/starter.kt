// Test cases use snake_case names (see the level description); both
// add_file and addFile style method names are accepted.
// Later levels may add arguments: give new parameters default values.

/** Bank account management with transfers and balance tracking. */
class TransactionProcessor {
    /** Create a new account. Returns true if created, false if already existing. */
    fun createAccount(accountId: String, initialBalance: Int = 0): Boolean {
        TODO()
    }

    /** Add amount to the balance. Returns the new balance, or null if not found. */
    fun deposit(accountId: String, amount: Int): Int? {
        TODO()
    }

    /** True on success, false on insufficient funds, null if an account is not found. */
    fun transfer(fromId: String, toId: String, amount: Int): Boolean? {
        TODO()
    }

    /** Return the current balance, or null if not found. */
    fun getBalance(accountId: String): Int? {
        TODO()
    }
}
