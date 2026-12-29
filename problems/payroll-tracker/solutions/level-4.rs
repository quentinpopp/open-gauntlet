use std::collections::HashMap;

#[derive(Default)]
struct Worker {
    entry_time: Option<i64>,
    total_time: i64,
    shifts: Vec<(i64, i64)>, // (start, end)
    rates: Vec<(i64, i64)>,  // (valid from, rate)
}

#[derive(Default)]
struct PayrollTracker {
    workers: HashMap<String, Worker>,
    double_paid: Vec<(i64, i64)>, // sorted, non-overlapping
}

impl PayrollTracker {
    fn new() -> Self {
        Self::default()
    }

    fn add_worker(&mut self, worker_id: &str, _position: &str, compensation: i64) -> bool {
        if self.workers.contains_key(worker_id) {
            return false;
        }
        let worker = Worker { rates: vec![(0, compensation)], ..Worker::default() };
        self.workers.insert(worker_id.to_string(), worker);
        true
    }

    fn register(&mut self, worker_id: &str, timestamp: i64) -> Option<String> {
        let worker = self.workers.get_mut(worker_id)?;
        match worker.entry_time.take() {
            None => worker.entry_time = Some(timestamp),
            Some(entry) => {
                worker.shifts.push((entry, timestamp));
                worker.total_time += timestamp - entry;
            }
        }
        Some("registered".to_string())
    }

    fn get_total(&self, worker_id: &str) -> Option<i64> {
        self.workers.get(worker_id).map(|worker| worker.total_time)
    }

    fn top_workers(&self, n: usize) -> Vec<String> {
        let mut entries: Vec<_> = self.workers.iter().collect();
        entries.sort_by(|a, b| b.1.total_time.cmp(&a.1.total_time).then(a.0.cmp(b.0)));
        entries.into_iter().take(n).map(|(id, w)| format!("{id}({})", w.total_time)).collect()
    }

    fn promote(&mut self, worker_id: &str, timestamp: i64, _position: &str, compensation: i64) -> Option<bool> {
        let worker = self.workers.get_mut(worker_id)?;
        // Mid-shift: close the shift at the old rate and reopen it
        if let Some(entry) = worker.entry_time {
            worker.shifts.push((entry, timestamp));
            worker.total_time += timestamp - entry;
            worker.entry_time = Some(timestamp);
        }
        worker.rates.push((timestamp, compensation));
        Some(true)
    }

    fn get_salary(&self, worker_id: &str, start: i64, end: i64) -> Option<i64> {
        let worker = self.workers.get(worker_id)?;
        let mut salary = 0;
        for &(shift_start, shift_end) in &worker.shifts {
            // Split each shift at the rate changes
            for (i, &(valid_from, rate)) in worker.rates.iter().enumerate() {
                let valid_to = worker.rates.get(i + 1).map_or(i64::MAX, |next| next.0);
                let from = shift_start.max(start).max(valid_from);
                let to = shift_end.min(end).min(valid_to);
                if from >= to {
                    continue;
                }
                let extra: i64 = self.double_paid.iter().map(|&(a, b)| (to.min(b) - from.max(a)).max(0)).sum();
                salary += (to - from + extra) * rate;
            }
        }
        Some(salary)
    }

    fn set_double_paid(&mut self, start: i64, end: i64) {
        self.double_paid.push((start, end));
        self.double_paid.sort();
        let mut merged: Vec<(i64, i64)> = Vec::new();
        for &(from, to) in &self.double_paid {
            match merged.last_mut() {
                Some(last) if from <= last.1 => last.1 = last.1.max(to),
                _ => merged.push((from, to)),
            }
        }
        self.double_paid = merged;
    }
}
