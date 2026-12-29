use std::collections::{BTreeSet, HashMap};

#[derive(Default)]
struct Job {
    status: &'static str,
    order: u64,
    priority: i64,
}

struct JobQueue {
    jobs: HashMap<String, Job>,
    // Highest priority first, then first in, first out
    pending: BTreeSet<(std::cmp::Reverse<i64>, u64, String)>,
    order: u64,
}

impl JobQueue {
    fn new() -> Self {
        JobQueue {
            jobs: HashMap::new(),
            pending: Default::default(),
            order: 0,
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

    fn dequeue(&mut self) -> Option<String> {
        let id = self.pending.pop_first()?.2;
        let job = self.jobs.get_mut(&id)?;
        job.status = "running";
        Some(id)
    }

    fn running(&mut self, job_id: &str) -> Option<&mut Job> {
        self.jobs.get_mut(job_id).filter(|job| job.status == "running")
    }

    fn complete(&mut self, job_id: &str) -> bool {
        self.running(job_id).map(|job| job.status = "completed").is_some()
    }

    fn fail(&mut self, job_id: &str) -> bool {
        self.running(job_id).map(|job| job.status = "failed").is_some()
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

    fn get_failed_jobs(&self) -> Vec<String> {
        self.find(|job| job.status == "failed")
    }
}
