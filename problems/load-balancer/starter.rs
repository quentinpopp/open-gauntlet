// Method names and types must match: the tests call them directly.
// Panic where the level says RuntimeError.
// The signatures may grow in later levels: add new arguments as Option<..>,
// so that calls without them still work (the tests pass None).
// Level 6 shares the balancer between threads.

use std::collections::HashMap;

/// Load Balancer
struct LoadBalancer {
}

impl LoadBalancer {
    fn new() -> Self {
        LoadBalancer {}
    }

    // ---- Level 1 ----
    fn add_server(&mut self, server_id: &str, capacity: i64) {
        todo!()
    }

    fn remove_server(&mut self, server_id: &str) {
        todo!()
    }

    fn route(&mut self, request_id: &str) -> Option<String> {
        todo!()
    }

    fn complete(&mut self, request_id: &str) {
        todo!()
    }

    // ---- Level 2 ----
    fn stats(&self, server_id: &str) -> HashMap<String, i64> {
        todo!()
    }

    fn top_servers(&self, n: usize) -> Vec<String> {
        todo!()
    }

    // ---- Level 3 ----
    fn route_at(&mut self, timestamp: i64, request_id: &str, ttl: Option<i64>) -> Option<String> {
        todo!()
    }

    fn complete_at(&mut self, timestamp: i64, request_id: &str) {
        todo!()
    }

    fn stats_at(&mut self, timestamp: i64, server_id: &str) -> HashMap<String, i64> {
        todo!()
    }

    fn top_servers_at(&self, timestamp: i64, n: usize) -> Vec<String> {
        todo!()
    }

    // ---- Level 4 ----
    fn snapshot(&mut self, timestamp: i64) -> String {
        todo!()
    }

    fn restore(&mut self, snapshot_id: &str) {
        todo!()
    }
}
