use std::collections::HashMap;

struct Payment {
    from_id: String,
    to_id: String,
    amount: i64,
    scheduled_at: i64,
    status: &'static str,
}

#[derive(Default)]
struct TransactionProcessor {
    accounts: HashMap<String, i64>, // id -> balance
    spending: HashMap<String, i64>, // id -> total outgoing
    payments: Vec<Payment>, // in creation order; the ID is the index
    history: Vec<(i64, String, i64)>, // (timestamp, id, change)
    merged_into: HashMap<String, String>,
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
        self.history.push((0, account_id.to_string(), balance));
        true
    }

    fn resolve(&self, id: &str) -> String {
        let mut id = id.to_string();
        while let Some(next) = self.merged_into.get(&id) {
            id = next.clone();
        }
        id
    }

    // Scheduled payments fire lazily, on the next operation with a timestamp
    fn process_due(&mut self, timestamp: Option<i64>) {
        let Some(now) = timestamp else { return };
        let mut due: Vec<usize> = (0..self.payments.len())
            .filter(|&i| self.payments[i].status == "pending" && self.payments[i].scheduled_at <= now)
            .collect();
        due.sort_by_key(|&i| self.payments[i].scheduled_at); // stable: ties keep creation order
        for i in due {
            let payment = &self.payments[i];
            let (from, to) = (self.resolve(&payment.from_id), self.resolve(&payment.to_id));
            let amount = payment.amount;
            let ok = self.accounts.contains_key(&from)
                && self.accounts.contains_key(&to)
                && self.move_money(&from, &to, amount, timestamp);
            self.payments[i].status = if ok { "executed" } else { "failed" };
        }
    }

    fn deposit(&mut self, account_id: &str, amount: i64, timestamp: Option<i64>) -> Option<i64> {
        self.process_due(timestamp);
        let balance = self.accounts.get_mut(account_id)?;
        *balance += amount;
        let balance = *balance;
        if let Some(time) = timestamp {
            self.history.push((time, account_id.to_string(), amount));
        }
        Some(balance)
    }

    fn transfer(&mut self, from_id: &str, to_id: &str, amount: i64, timestamp: Option<i64>) -> Option<bool> {
        self.process_due(timestamp);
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
        if let Some(time) = timestamp {
            self.history.push((time, from_id.to_string(), -amount));
            self.history.push((time, to_id.to_string(), amount));
        }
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

    fn schedule_payment(&mut self, from_id: &str, to_id: &str, amount: i64, scheduled_at: i64) -> Option<String> {
        if !self.accounts.contains_key(from_id) || !self.accounts.contains_key(to_id) {
            return None;
        }
        let id = format!("payment_{}", self.payments.len());
        self.payments.push(Payment {
            from_id: from_id.to_string(),
            to_id: to_id.to_string(),
            amount,
            scheduled_at,
            status: "pending",
        });
        Some(id)
    }

    fn cancel_payment(&mut self, payment_id: &str) -> bool {
        let index = payment_id.strip_prefix("payment_").and_then(|n| n.parse::<usize>().ok());
        match index.and_then(|i| self.payments.get_mut(i)) {
            Some(payment) if payment.status == "pending" => {
                payment.status = "cancelled";
                true
            }
            _ => false,
        }
    }

    fn merge_accounts(&mut self, id1: &str, id2: &str) -> Option<bool> {
        if id1 == id2 {
            return Some(false);
        }
        if !self.accounts.contains_key(id1) || !self.accounts.contains_key(id2) {
            return None;
        }
        let balance = self.accounts.remove(id2)?;
        *self.accounts.get_mut(id1)? += balance;
        // id2's outgoing payments are cancelled, incoming ones are redirected
        for payment in self.payments.iter_mut().filter(|p| p.status == "pending") {
            if payment.from_id == id2 {
                payment.status = "cancelled";
            }
            if payment.to_id == id2 {
                payment.to_id = id1.to_string();
            }
        }
        self.spending.remove(id2);
        self.merged_into.insert(id2.to_string(), id1.to_string());
        Some(true)
    }

    fn get_balance_at(&self, account_id: &str, time_at: i64) -> Option<i64> {
        let mut entries = self.history.iter().filter(|(_, id, _)| id == account_id).peekable();
        entries.peek()?;
        Some(entries.filter(|(time, _, _)| *time <= time_at).map(|(_, _, change)| change).sum())
    }
}
