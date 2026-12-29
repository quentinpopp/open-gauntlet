// Method names and types must match: the tests call them directly.
// Panic where the level says RuntimeError.
// The signatures may grow in later levels: add new arguments as Option<..>,
// so that calls without them still work (the tests pass None).

/// Task Scheduler
struct Scheduler {
}

impl Scheduler {
    fn new() -> Self {
        Scheduler {}
    }

    // ---- Level 1 ----
    fn schedule(&mut self, task_id: &str, deadline: i64) {
        todo!()
    }

    fn process_due(&mut self, now: i64) -> Vec<String> {
        todo!()
    }

    fn pending_count(&self) -> usize {
        todo!()
    }

    // ---- Level 2 ----
    fn cancel(&mut self, task_id: &str) {
        todo!()
    }

    fn peek_next(&self) -> Option<(String, i64)> {
        todo!()
    }

    fn tasks_due_by(&self, now: i64) -> usize {
        todo!()
    }

    // ---- Level 3 ----
    fn reschedule(&mut self, task_id: &str, new_deadline: i64) {
        todo!()
    }

    fn schedule_with_priority(&mut self, task_id: &str, deadline: i64, priority: i64) {
        todo!()
    }
}
