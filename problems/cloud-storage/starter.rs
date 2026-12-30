// The signatures may grow in later levels: add new arguments as Option<..>,
// so that calls without them still work (the tests pass None).

/// A flat file storage system. Files have names and sizes and share one namespace.
struct CloudStorage {
}

impl CloudStorage {
    fn new() -> Self {
        CloudStorage {}
    }

    /// Add a file. Returns true if added, false if the name already exists.
    fn add_file(&mut self, name: &str, size: i64) -> bool {
        todo!()
    }

    /// Return the file size, or None if not found.
    fn get_file_size(&self, name: &str) -> Option<i64> {
        todo!()
    }

    /// Copy a file. Returns false if the source doesn't exist.
    fn copy_file(&mut self, name_from: &str, name_to: &str) -> bool {
        todo!()
    }
}
