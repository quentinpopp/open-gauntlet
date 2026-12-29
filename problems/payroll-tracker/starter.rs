// The signatures may grow in later levels: add new arguments as Option<..>,
// so that calls without them still work (the tests pass None).

/// Track worker check-in and check-out times.
struct PayrollTracker {
}

impl PayrollTracker {
    fn new() -> Self {
        PayrollTracker {}
    }

    /// Register a new worker. Returns false if the worker already exists.
    fn add_worker(&mut self, worker_id: &str, position: &str, compensation: i64) -> bool {
        todo!()
    }

    /// Record an entry or exit. Returns "registered", or null if not found.
    fn register(&mut self, worker_id: &str, timestamp: i64) -> Option<String> {
        todo!()
    }

    /// Total time in the office, or null if not found.
    fn get_total(&self, worker_id: &str) -> Option<i64> {
        todo!()
    }
}
