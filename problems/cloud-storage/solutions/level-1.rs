use std::collections::HashMap;

#[derive(Default)]
struct CloudStorage {
    files: HashMap<String, i64>, // name -> size
}

impl CloudStorage {
    fn new() -> Self {
        Self::default()
    }

    fn add_file(&mut self, name: &str, size: i64) -> bool {
        if self.files.contains_key(name) {
            return false;
        }
        self.files.insert(name.to_string(), size);
        true
    }

    fn get_file_size(&self, name: &str) -> Option<i64> {
        self.files.get(name).copied()
    }

    fn copy_file(&mut self, name_from: &str, name_to: &str) -> bool {
        match self.files.get(name_from).copied() {
            Some(size) => {
                self.files.insert(name_to.to_string(), size);
                true
            }
            None => false,
        }
    }
}
