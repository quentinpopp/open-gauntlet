use std::collections::HashMap;

#[derive(Default)]
struct Worker {
    entry_time: Option<i64>,
    total_time: i64,
}

#[derive(Default)]
struct PayrollTracker {
    workers: HashMap<String, Worker>,
}

impl PayrollTracker {
    fn new() -> Self {
        Self::default()
    }

    fn add_worker(&mut self, worker_id: &str, _position: &str, compensation: i64) -> bool {
        if self.workers.contains_key(worker_id) {
            return false;
        }
        let worker = Worker::default();
        self.workers.insert(worker_id.to_string(), worker);
        true
    }

    fn register(&mut self, worker_id: &str, timestamp: i64) -> Option<String> {
        let worker = self.workers.get_mut(worker_id)?;
        match worker.entry_time.take() {
            None => worker.entry_time = Some(timestamp),
            Some(entry) => {
                worker.total_time += timestamp - entry;
            }
        }
        Some("registered".to_string())
    }

    fn get_total(&self, worker_id: &str) -> Option<i64> {
        self.workers.get(worker_id).map(|worker| worker.total_time)
    }
}
