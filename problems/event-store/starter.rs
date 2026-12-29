// The signatures may grow in later levels: add new arguments as Option<..>,
// so that calls without them still work (the tests pass None).
//
// Value is a JSON-like enum the runner provides (no import needed):
// Null, Bool(bool), Int(i64), Float(f64), Str(String), List(Vec<Value>),
// Map(HashMap<String, Value>)

use std::collections::HashMap;

/// An append-only event log with state projection (last write wins per key).
struct EventStore {
}

impl EventStore {
    fn new() -> Self {
        EventStore {}
    }

    /// Append an event to a stream. Returns the 0-indexed position.
    fn append(&mut self, stream_id: &str, event_type: &str, data: HashMap<String, Value>) -> usize {
        todo!()
    }

    /// All events of the stream, ordered by position (keys: position, event_type, data).
    fn get_events(&self, stream_id: &str) -> Vec<HashMap<String, Value>> {
        todo!()
    }

    /// Merge all event data of the stream in order.
    fn get_current_state(&self, stream_id: &str) -> HashMap<String, Value> {
        todo!()
    }

    /// A sorted list of all stream IDs.
    fn list_streams(&self) -> Vec<String> {
        todo!()
    }
}
