use std::collections::{BTreeSet, HashMap};

#[derive(Clone)]
struct Server {
    capacity: i64,
    load: i64,
    handled: i64,
}

#[derive(Clone)]
struct Request {
    server_id: String,
    expiry: Option<i64>,
}

#[derive(Clone, Default)]
struct State {
    servers: HashMap<String, Server>,
    active: HashMap<String, Request>,
    free: BTreeSet<(i64, String)>, // servers with free capacity, least loaded first
    now: i64,
}

impl State {
    fn server(&self, id: &str) -> &Server {
        match self.servers.get(id) {
            Some(server) => server,
            None => panic!("unknown server"),
        }
    }

    fn change_load(&mut self, id: &str, delta: i64) {
        let server = self.servers.get_mut(id).unwrap();
        self.free.remove(&(server.load, id.to_string()));
        server.load += delta;
        if server.load < server.capacity {
            self.free.insert((server.load, id.to_string()));
        }
    }

    fn add_server(&mut self, id: &str, capacity: i64) {
        if self.servers.contains_key(id) {
            panic!("server exists");
        }
        self.servers.insert(id.to_string(), Server { capacity, load: 0, handled: 0 });
        if capacity > 0 {
            self.free.insert((0, id.to_string()));
        }
    }

    fn remove_server(&mut self, id: &str) {
        let load = self.server(id).load;
        self.free.remove(&(load, id.to_string()));
        self.servers.remove(id);
        self.active.retain(|_, request| request.server_id != id);
    }

    fn route(&mut self, request_id: &str, expiry: Option<i64>) -> Option<String> {
        if self.active.contains_key(request_id) {
            panic!("already active");
        }
        let id = self.free.first()?.1.clone();
        self.change_load(&id, 1);
        self.servers.get_mut(&id).unwrap().handled += 1;
        self.active.insert(request_id.to_string(), Request { server_id: id.clone(), expiry });
        Some(id)
    }

    fn complete(&mut self, request_id: &str) {
        let Some(request) = self.active.remove(request_id) else {
            panic!("not active");
        };
        self.change_load(&request.server_id, -1);
    }

    fn stats(&self, id: &str) -> HashMap<String, i64> {
        let server = self.server(id);
        HashMap::from([
            ("capacity".to_string(), server.capacity),
            ("current_load".to_string(), server.load),
            ("total_handled".to_string(), server.handled),
        ])
    }

    fn top_servers(&self, n: usize) -> Vec<String> {
        let mut ids: Vec<&String> = self.servers.keys().collect();
        ids.sort_by_key(|id| (-self.servers[*id].handled, *id));
        ids.into_iter().take(n).cloned().collect()
    }

    fn advance(&mut self, timestamp: i64) {
        self.now = self.now.max(timestamp);
        let expired: Vec<String> = self
            .active
            .iter()
            .filter(|(_, request)| request.expiry.is_some_and(|end| end <= self.now))
            .map(|(id, _)| id.clone())
            .collect();
        for id in expired {
            self.complete(&id);
        }
    }
}

#[derive(Default)]
struct LoadBalancer {
    state: State,
    snapshots: HashMap<String, State>,
}

impl LoadBalancer {
    fn new() -> Self {
        Self::default()
    }

    fn add_server(&mut self, server_id: &str, capacity: i64) {
        self.state.add_server(server_id, capacity);
    }

    fn remove_server(&mut self, server_id: &str) {
        self.state.remove_server(server_id);
    }

    fn route(&mut self, request_id: &str) -> Option<String> {
        self.state.route(request_id, None)
    }

    fn complete(&mut self, request_id: &str) {
        self.state.complete(request_id);
    }

    fn stats(&self, server_id: &str) -> HashMap<String, i64> {
        self.state.stats(server_id)
    }

    fn top_servers(&self, n: usize) -> Vec<String> {
        self.state.top_servers(n)
    }

    fn route_at(&mut self, timestamp: i64, request_id: &str, ttl: Option<i64>) -> Option<String> {
        self.state.advance(timestamp);
        let expiry = ttl.map(|ttl| self.state.now + ttl);
        self.state.route(request_id, expiry)
    }

    fn complete_at(&mut self, timestamp: i64, request_id: &str) {
        self.state.advance(timestamp);
        self.state.complete(request_id);
    }

    fn stats_at(&mut self, timestamp: i64, server_id: &str) -> HashMap<String, i64> {
        self.state.advance(timestamp);
        self.state.stats(server_id)
    }

    fn top_servers_at(&mut self, timestamp: i64, n: usize) -> Vec<String> {
        self.state.advance(timestamp);
        self.state.top_servers(n)
    }

    fn snapshot(&mut self, timestamp: i64) -> String {
        self.state.advance(timestamp);
        let id = format!("snap_{}", self.snapshots.len() + 1);
        self.snapshots.insert(id.clone(), self.state.clone());
        id
    }

    fn restore(&mut self, snapshot_id: &str) {
        match self.snapshots.get(snapshot_id) {
            Some(saved) => self.state = saved.clone(),
            None => panic!("unknown snapshot"),
        }
    }
}
