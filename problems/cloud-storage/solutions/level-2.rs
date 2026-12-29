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

    fn find_file(&self, prefix: &str, suffix: &str) -> Vec<String> {
        let mut names: Vec<String> = self
            .files
            .keys()
            .filter(|name| name.starts_with(prefix) && name.ends_with(suffix))
            .cloned()
            .collect();
        names.sort_by(|a, b| self.files[b].cmp(&self.files[a]).then(a.cmp(b)));
        names.truncate(10);
        names
    }
}
