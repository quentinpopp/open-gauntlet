// The signatures may grow in later levels: add new arguments as Option<..>,
// so that calls without them still work (the tests pass None).

/// Bank account management with transfers and balance tracking.
struct TransactionProcessor {
}

impl TransactionProcessor {
    fn new() -> Self {
        TransactionProcessor {}
    }

    /// Create a new account. Returns true if created, false if it already exists.
    fn create_account(&mut self, account_id: &str, initial_balance: Option<i64>) -> bool {
        todo!()
    }

    /// Add amount to the balance. Returns the new balance, or None if not found.
    fn deposit(&mut self, account_id: &str, amount: i64) -> Option<i64> {
        todo!()
    }

    /// True on success, false on insufficient funds, None if an account is not found.
    fn transfer(&mut self, from_id: &str, to_id: &str, amount: i64) -> Option<bool> {
        todo!()
    }

    /// Return the current balance, or None if not found.
    fn get_balance(&self, account_id: &str) -> Option<i64> {
        todo!()
    }
}
