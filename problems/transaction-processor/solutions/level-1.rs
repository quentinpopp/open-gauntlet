use std::collections::HashMap;

#[derive(Default)]
struct TransactionProcessor {
    accounts: HashMap<String, i64>, // id -> balance
}

impl TransactionProcessor {
    fn new() -> Self {
        Self::default()
    }

    // The initial balance is optional: the tests pass None when they leave it out
    fn create_account(&mut self, account_id: &str, initial_balance: Option<i64>) -> bool {
        if self.accounts.contains_key(account_id) {
            return false;
        }
        let balance = initial_balance.unwrap_or(0);
        self.accounts.insert(account_id.to_string(), balance);
        true
    }

    fn deposit(&mut self, account_id: &str, amount: i64) -> Option<i64> {
        let balance = self.accounts.get_mut(account_id)?;
        *balance += amount;
        let balance = *balance;
        Some(balance)
    }

    fn transfer(&mut self, from_id: &str, to_id: &str, amount: i64) -> Option<bool> {
        let timestamp = None;
        if !self.accounts.contains_key(from_id) || !self.accounts.contains_key(to_id) {
            return None;
        }
        Some(self.move_money(from_id, to_id, amount, timestamp))
    }

    fn move_money(&mut self, from_id: &str, to_id: &str, amount: i64, timestamp: Option<i64>) -> bool {
        if self.accounts[from_id] < amount {
            return false;
        }
        *self.accounts.get_mut(from_id).unwrap() -= amount;
        *self.accounts.get_mut(to_id).unwrap() += amount;
        true
    }

    fn get_balance(&self, account_id: &str) -> Option<i64> {
        self.accounts.get(account_id).copied()
    }
}
