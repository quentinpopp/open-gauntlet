// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: make them optional.

/** Bank account management with transfers and balance tracking. */
class TransactionProcessor {
    /** Create a new account. Returns true if created, false if it already exists. */
    createAccount(accountId: string, initialBalance?: number): boolean {
        throw new TypeError("not implemented");
    }

    /** Add amount to the balance. Returns the new balance, or null if not found. */
    deposit(accountId: string, amount: number): number | null {
        throw new TypeError("not implemented");
    }

    /** True on success, false on insufficient funds, null if an account is not found. */
    transfer(fromId: string, toId: string, amount: number): boolean | null {
        throw new TypeError("not implemented");
    }

    /** Return the current balance, or null if not found. */
    getBalance(accountId: string): number | null {
        throw new TypeError("not implemented");
    }
}
