// The signatures may grow in later levels: add new arguments as Option<..>,
// so that calls without them still work (the tests pass None).
//
// Value is a JSON-like enum the runner provides (no import needed):
// Null, Bool(bool), Int(i64), Float(f64), Str(String), List(Vec<Value>),
// Map(HashMap<String, Value>)

use std::collections::HashMap;

/// A FIFO work queue. Jobs go from pending to running to completed or failed.
struct JobQueue {
}

impl JobQueue {
    fn new() -> Self {
        JobQueue {}
    }

    /// Add a job to the queue. Returns true if added.
    fn enqueue(&mut self, job_id: &str, payload: HashMap<String, Value>) -> bool {
        todo!()
    }

    /// Take the oldest pending job and mark it as running, or None.
    fn dequeue(&mut self) -> Option<String> {
        todo!()
    }

    /// Mark a running job as completed.
    fn complete(&mut self, job_id: &str) -> bool {
        todo!()
    }

    /// Mark a running job as failed.
    fn fail(&mut self, job_id: &str) -> bool {
        todo!()
    }

    /// pending, running, completed, failed or not_found.
    fn get_status(&self, job_id: &str) -> String {
        todo!()
    }
}
