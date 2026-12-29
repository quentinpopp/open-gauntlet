use std::collections::{BTreeSet, HashMap};

#[derive(Default)]
struct Job {
    status: &'static str,
    order: u64,
    priority: i64,
    attempts: u32,
    retry_at: i64,
    dequeued_at: i64,
    timeout: Option<i64>,
}

struct JobQueue {
    jobs: HashMap<String, Job>,
    // Highest priority first, then first in, first out
    pending: BTreeSet<(std::cmp::Reverse<i64>, u64, String)>,
    order: u64,
    max_attempts: u32,
    base_backoff: i64,
    now: i64, // timestamp of the last check_timeouts call
}

impl JobQueue {
    fn new() -> Self {
        JobQueue {
            jobs: HashMap::new(),
            pending: Default::default(),
            order: 0,
            max_attempts: 3,
            base_backoff: 5,
            now: 0,
        }
    }

    fn insert(&mut self, job_id: &str) {
        let job = &self.jobs[job_id];
        self.pending.insert((std::cmp::Reverse(job.priority), job.order, job_id.to_string()));
    }

    fn enqueue(&mut self, job_id: &str, _payload: HashMap<String, Value>, priority: Option<i64>) -> bool {
        if self.jobs.contains_key(job_id) {
            return false;
        }
        let priority = priority.unwrap_or(0);
        let job = Job { status: "pending", order: self.order, priority, ..Job::default() };
        self.order += 1;
        self.jobs.insert(job_id.to_string(), job);
        self.insert(job_id);
        true
    }

    fn dequeue(&mut self, visibility_timeout: Option<i64>) -> Option<String> {
        let id = self.pending.pop_first()?.2;
        let job = self.jobs.get_mut(&id)?;
        job.status = "running";
        job.dequeued_at = self.now;
        job.timeout = visibility_timeout;
        Some(id)
    }

    fn running(&mut self, job_id: &str) -> Option<&mut Job> {
        self.jobs.get_mut(job_id).filter(|job| job.status == "running")
    }

    fn complete(&mut self, job_id: &str) -> bool {
        self.running(job_id).map(|job| job.status = "completed").is_some()
    }

    fn fail(&mut self, job_id: &str) -> bool {
        let (max_attempts, base_backoff) = (self.max_attempts, self.base_backoff);
        let Some(job) = self.running(job_id) else { return false };
        job.attempts += 1;
        if job.attempts >= max_attempts {
            job.status = "dead_letter";
        } else {
            job.status = "retrying";
            job.retry_at += base_backoff * (1 << (job.attempts - 1)); // exponential backoff
        }
        true
    }

    fn get_status(&self, job_id: &str) -> String {
        self.jobs.get(job_id).map_or("not_found", |job| job.status).to_string()
    }

    fn peek(&self, n: usize) -> Vec<String> {
        self.pending.iter().take(n).map(|entry| entry.2.clone()).collect()
    }

    fn queue_length(&self) -> usize {
        self.pending.len()
    }

    // IDs of the matching jobs, sorted
    fn find(&self, matches: impl Fn(&Job) -> bool) -> Vec<String> {
        let mut ids: Vec<String> = self.jobs.iter().filter(|(_, job)| matches(job)).map(|(id, _)| id.clone()).collect();
        ids.sort();
        ids
    }

    fn configure(&mut self, attempts: u32, backoff: i64) {
        self.max_attempts = attempts;
        self.base_backoff = backoff;
    }

    fn requeue(&mut self, due: Vec<String>) -> Vec<String> {
        for id in &due {
            if let Some(job) = self.jobs.get_mut(id) {
                job.status = "pending";
            }
            self.insert(id);
        }
        due
    }

    fn process_retries(&mut self, timestamp: i64) -> Vec<String> {
        let due = self.find(|job| job.status == "retrying" && job.retry_at <= timestamp);
        self.requeue(due)
    }

    fn get_dead_letter(&self) -> Vec<(String, u32)> {
        self.find(|job| job.status == "dead_letter")
            .into_iter()
            .map(|id| {
                let attempts = self.jobs[&id].attempts;
                (id, attempts)
            })
            .collect()
    }

    fn check_timeouts(&mut self, timestamp: i64) -> Vec<String> {
        self.now = timestamp;
        let due = self.find(|job| {
            job.status == "running" && job.timeout.is_some_and(|t| timestamp >= job.dequeued_at + t)
        });
        self.requeue(due)
    }

    fn extend_visibility(&mut self, job_id: &str, additional_seconds: i64) -> bool {
        match self.running(job_id).and_then(|job| job.timeout.as_mut()) {
            Some(timeout) => {
                *timeout += additional_seconds;
                true
            }
            None => false,
        }
    }

    fn get_running_jobs(&self) -> Vec<(String, Option<i64>)> {
        self.find(|job| job.status == "running")
            .into_iter()
            .map(|id| {
                let job = &self.jobs[&id];
                let remaining = job.timeout.map(|t| job.dequeued_at + t - self.now);
                (id, remaining)
            })
            .collect()
    }
}
