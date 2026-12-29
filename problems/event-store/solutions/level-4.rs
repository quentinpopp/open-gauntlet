use std::collections::HashMap;

// Value is provided by the runner (see the starter code)
type Data = HashMap<String, Value>;

#[derive(Default)]
struct EventStore {
    streams: HashMap<String, Vec<Data>>, // each event: position, event_type, data
    snapshots: HashMap<String, Vec<(usize, Data)>>,
    aggregates: HashMap<String, Vec<String>>, // name -> stream IDs
}

fn merge(events: &[Data]) -> Data {
    let mut state = Data::new();
    for event in events {
        if let Some(Value::Map(data)) = event.get("data") {
            state.extend(data.clone());
        }
    }
    state
}

impl EventStore {
    fn new() -> Self {
        Self::default()
    }

    fn events(&self, stream_id: &str) -> &[Data] {
        self.streams.get(stream_id).map_or(&[], Vec::as_slice)
    }

    fn append(&mut self, stream_id: &str, event_type: &str, data: Data) -> usize {
        let stream = self.streams.entry(stream_id.to_string()).or_default();
        let position = stream.len();
        stream.push(HashMap::from([
            ("position".to_string(), Value::Int(position as i64)),
            ("event_type".to_string(), Value::Str(event_type.to_string())),
            ("data".to_string(), Value::Map(data)),
        ]));
        position
    }

    fn get_events(&self, stream_id: &str) -> Vec<Data> {
        self.events(stream_id).to_vec()
    }

    fn get_current_state(&self, stream_id: &str) -> Data {
        self.get_state_at(stream_id, self.events(stream_id).len())
    }

    fn list_streams(&self) -> Vec<String> {
        let mut ids: Vec<String> = self.streams.keys().cloned().collect();
        ids.sort();
        ids
    }

    fn get_events_from(&self, stream_id: &str, from_position: usize) -> Vec<Data> {
        self.events(stream_id).iter().skip(from_position).cloned().collect()
    }

    // Start from the newest usable snapshot and replay only the events after it
    fn get_state_at(&self, stream_id: &str, version: usize) -> Data {
        let start = self
            .snapshots
            .get(stream_id)
            .and_then(|list| list.iter().rev().find(|(at, _)| *at <= version));
        let (from, mut state) = start.map_or((0, Data::new()), |(at, state)| (at + 1, state.clone()));
        let events = self.events(stream_id);
        let end = events.len().min(version + 1);
        state.extend(merge(&events[from.min(end)..end]));
        state
    }

    fn count_events(&self, stream_id: &str) -> usize {
        self.events(stream_id).len()
    }

    fn get_event(&self, stream_id: &str, position: usize) -> Option<Data> {
        self.events(stream_id).get(position).cloned()
    }

    fn create_snapshot(&mut self, stream_id: &str) -> Option<usize> {
        let events = self.streams.get(stream_id)?;
        let version = events.len() - 1;
        let state = merge(events);
        self.snapshots.entry(stream_id.to_string()).or_default().push((version, state));
        Some(version)
    }

    fn create_aggregate(&mut self, name: &str, stream_ids: Vec<String>) -> bool {
        if self.aggregates.contains_key(name) {
            return false;
        }
        self.aggregates.insert(name.to_string(), stream_ids);
        true
    }

    fn get_aggregate(&self, name: &str) -> Option<Data> {
        let mut ids = self.aggregates.get(name)?.clone();
        ids.sort();
        let events: Vec<Data> = ids.iter().flat_map(|id| self.events(id).to_vec()).collect();
        Some(merge(&events))
    }

    fn get_event_count_by_type(&self, event_type: &str) -> usize {
        let wanted = Value::Str(event_type.to_string());
        self.streams.values().flatten().filter(|event| event.get("event_type") == Some(&wanted)).count()
    }

    fn replay_from(&self, stream_id: &str, from_position: usize) -> Option<Vec<Data>> {
        self.streams.contains_key(stream_id).then(|| self.get_events_from(stream_id, from_position))
    }
}
