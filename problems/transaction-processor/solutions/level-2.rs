use std::collections::HashMap;

#[derive(Default)]
struct TransactionProcessor {
    accounts: HashMap<String, i64>, // id -> balance
    spending: HashMap<String, i64>, // id -> total outgoing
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
        self.spending.insert(account_id.to_string(), 0);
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
        *self.spending.get_mut(from_id).unwrap() += amount;
        true
    }

    fn get_balance(&self, account_id: &str) -> Option<i64> {
        self.accounts.get(account_id).copied()
    }

    fn top_spenders(&self, n: usize) -> Vec<String> {
        let mut entries: Vec<_> = self.spending.iter().collect();
        entries.sort_by(|a, b| b.1.cmp(a.1).then(a.0.cmp(b.0)));
        entries.into_iter().take(n).map(|(id, total)| format!("{id}({total})")).collect()
    }
}
