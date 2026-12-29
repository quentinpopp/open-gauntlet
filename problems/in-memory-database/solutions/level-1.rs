use std::collections::HashMap;

struct Entry {
    value: String,
}

#[derive(Default)]
struct InMemoryDatabase {
    data: HashMap<String, HashMap<String, Entry>>,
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
}
