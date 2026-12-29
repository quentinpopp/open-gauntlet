use std::cmp::Reverse;
use std::collections::{BTreeSet, HashMap};

// Sorted by deadline, then higher priority, then id
type Key = (i64, Reverse<i64>, String);

#[derive(Default)]
struct Scheduler {
    tasks: HashMap<String, (i64, i64)>, // id -> (deadline, priority)
    queue: BTreeSet<Key>,
}

impl Scheduler {
    fn new() -> Self {
        Self::default()
    }

    fn put(&mut self, task_id: &str, deadline: i64, priority: i64) {
        self.tasks.insert(task_id.to_string(), (deadline, priority));
        self.queue.insert((deadline, Reverse(priority), task_id.to_string()));
    }

    fn add(&mut self, task_id: &str, deadline: i64, priority: i64) {
        if self.tasks.contains_key(task_id) {
            panic!("already queued");
        }
        self.put(task_id, deadline, priority);
    }

    fn schedule(&mut self, task_id: &str, deadline: i64) {
        self.add(task_id, deadline, 0);
    }

    fn process_due(&mut self, now: i64) -> Vec<String> {
        let mut result = Vec::new();
        while self.queue.first().is_some_and(|key| key.0 <= now) {
            let (_, _, id) = self.queue.pop_first().unwrap();
            self.tasks.remove(&id);
            result.push(id);
        }
        result
    }

    fn pending_count(&self) -> usize {
        self.tasks.len()
    }

    // Removes the task and returns its priority
    fn remove(&mut self, task_id: &str) -> i64 {
        let Some((deadline, priority)) = self.tasks.remove(task_id) else {
            panic!("not queued");
        };
        self.queue.remove(&(deadline, Reverse(priority), task_id.to_string()));
        priority
    }

    fn cancel(&mut self, task_id: &str) {
        self.remove(task_id);
    }

    fn peek_next(&self) -> Option<(String, i64)> {
        self.queue.first().map(|key| (key.2.clone(), key.0))
    }

    fn tasks_due_by(&self, now: i64) -> usize {
        self.tasks.values().filter(|task| task.0 <= now).count()
    }

    fn reschedule(&mut self, task_id: &str, new_deadline: i64) {
        let priority = self.remove(task_id);
        self.put(task_id, new_deadline, priority);
    }

    fn schedule_with_priority(&mut self, task_id: &str, deadline: i64, priority: i64) {
        self.add(task_id, deadline, priority);
    }
}
