use std::collections::{BTreeMap, HashMap};

struct Entry {
    value: String,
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
        self.put(key, field, Entry { value: value.to_string() });
    }

    fn get(&self, key: &str, field: &str) -> Option<String> {
        self.data.get(key)?.get(field).map(|entry| entry.value.clone())
    }

    fn delete(&mut self, key: &str, field: &str) -> bool {
        self.data.get_mut(key).is_some_and(|fields| fields.remove(field).is_some())
    }

    fn format(&self, key: &str, prefix: &str) -> String {
        let parts: Vec<String> = self
            .data
            .get(key)
            .into_iter()
            .flatten()
            .filter(|(field, _)| field.starts_with(prefix))
            .map(|(field, entry)| format!("{field}({})", entry.value))
            .collect();
        parts.join(", ")
    }

    fn scan(&self, key: &str) -> String {
        self.format(key, "")
    }

    fn scan_by_prefix(&self, key: &str, prefix: &str) -> String {
        self.format(key, prefix)
    }
}
