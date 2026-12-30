// The signatures may grow in later levels: add new arguments as Option<..>,
// so that calls without them still work (the tests pass None).

/// A key-field-value store: each key holds multiple (field, value) pairs.
struct InMemoryDatabase {
}

impl InMemoryDatabase {
    fn new() -> Self {
        InMemoryDatabase {}
    }

    /// Insert or update a field in the record at key.
    fn set(&mut self, key: &str, field: &str, value: &str) {
        todo!()
    }

    /// The value of field in the record at key, or None if not found.
    fn get(&self, key: &str, field: &str) -> Option<String> {
        todo!()
    }

    /// Remove a field. Returns true if deleted, false if not found.
    fn delete(&mut self, key: &str, field: &str) -> bool {
        todo!()
    }
}
