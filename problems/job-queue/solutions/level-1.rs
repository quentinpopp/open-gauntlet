use std::collections::{HashMap, VecDeque};

#[derive(Default)]
struct Job {
    status: &'static str,
}

struct JobQueue {
    jobs: HashMap<String, Job>,
    pending: VecDeque<String>,
}

impl JobQueue {
    fn new() -> Self {
        JobQueue {
            jobs: HashMap::new(),
            pending: Default::default(),
        }
    }

    fn enqueue(&mut self, job_id: &str, _payload: HashMap<String, Value>) -> bool {
        if self.jobs.contains_key(job_id) {
            return false;
        }
        self.jobs.insert(job_id.to_string(), Job { status: "pending", ..Job::default() });
        self.pending.push_back(job_id.to_string());
        true
    }

    fn dequeue(&mut self) -> Option<String> {
        let id = self.pending.pop_front()?;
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
}
