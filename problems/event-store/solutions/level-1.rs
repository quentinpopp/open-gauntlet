use std::collections::HashMap;

// Value is provided by the runner (see the starter code)
type Data = HashMap<String, Value>;

#[derive(Default)]
struct EventStore {
    streams: HashMap<String, Vec<Data>>, // each event: position, event_type, data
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
        merge(self.events(stream_id))
    }

    fn list_streams(&self) -> Vec<String> {
        let mut ids: Vec<String> = self.streams.keys().cloned().collect();
        ids.sort();
        ids
    }
}
