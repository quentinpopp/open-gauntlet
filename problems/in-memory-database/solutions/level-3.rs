use std::collections::{BTreeMap, HashMap};

struct Entry {
    value: String,
    expiry: Option<i64>, // None means the field never expires
}

impl Entry {
    fn is_alive(&self, timestamp: Option<i64>) -> bool {
        match (self.expiry, timestamp) {
            (Some(expiry), Some(now)) => now < expiry,
            _ => true,
        }
    }
}

#[derive(Default)]
struct InMemoryDatabase {
    data: HashMap<String, BTreeMap<String, Entry>>, // fields stay sorted
}

impl InMemoryDatabase {
    fn new() -> Self {
        Self::default()
    }

    fn put(&mut self, key: &str, field: &str, entry: Entry) {
        self.data.entry(key.to_string()).or_default().insert(field.to_string(), entry);
    }

    fn set(&mut self, key: &str, field: &str, value: &str) {
        self.put(key, field, Entry { value: value.to_string(), expiry: None });
    }

    fn get(&self, key: &str, field: &str) -> Option<String> {
        self.data.get(key)?.get(field).map(|entry| entry.value.clone())
    }

    fn delete(&mut self, key: &str, field: &str) -> bool {
        self.data.get_mut(key).is_some_and(|fields| fields.remove(field).is_some())
    }

    fn format(&self, key: &str, prefix: &str, timestamp: Option<i64>) -> String {
        let parts: Vec<String> = self
            .data
            .get(key)
            .into_iter()
            .flatten()
            .filter(|(field, entry)| field.starts_with(prefix) && entry.is_alive(timestamp))
            .map(|(field, entry)| format!("{field}({})", entry.value))
            .collect();
        parts.join(", ")
    }

    fn scan(&self, key: &str) -> String {
        self.format(key, "", None)
    }

    fn scan_by_prefix(&self, key: &str, prefix: &str) -> String {
        self.format(key, prefix, None)
    }

    fn set_at(&mut self, key: &str, field: &str, value: &str, _timestamp: i64) {
        self.set(key, field, value);
    }

    fn set_at_with_ttl(&mut self, key: &str, field: &str, value: &str, timestamp: i64, ttl: i64) {
        self.put(key, field, Entry { value: value.to_string(), expiry: Some(timestamp + ttl) });
    }

    fn get_at(&self, key: &str, field: &str, timestamp: i64) -> Option<String> {
        let entry = self.data.get(key)?.get(field)?;
        entry.is_alive(Some(timestamp)).then(|| entry.value.clone())
    }

    fn delete_at(&mut self, key: &str, field: &str, timestamp: i64) -> bool {
        self.get_at(key, field, timestamp).is_some() && self.delete(key, field)
    }

    fn scan_at(&self, key: &str, timestamp: i64) -> String {
        self.format(key, "", Some(timestamp))
    }

    fn scan_by_prefix_at(&self, key: &str, prefix: &str, timestamp: i64) -> String {
        self.format(key, prefix, Some(timestamp))
    }
}
