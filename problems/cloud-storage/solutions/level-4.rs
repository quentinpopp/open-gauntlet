use std::collections::HashMap;

#[derive(Default)]
struct CloudStorage {
    files: HashMap<String, i64>, // name -> size
    owners: HashMap<String, String>, // name -> user_id
    capacity: HashMap<String, i64>,  // user_id -> capacity
}

impl CloudStorage {
    fn new() -> Self {
        Self::default()
    }

    fn files_of(&self, user_id: &str) -> Vec<String> {
        self.owners.iter().filter(|(_, owner)| *owner == user_id).map(|(name, _)| name.clone()).collect()
    }

    fn remaining(&self, user_id: &str) -> i64 {
        self.capacity[user_id] - self.files_of(user_id).iter().map(|name| self.files[name]).sum::<i64>()
    }

    fn put(&mut self, user_id: &str, name: &str, size: i64) {
        self.files.insert(name.to_string(), size);
        self.owners.insert(name.to_string(), user_id.to_string());
    }

    fn remove(&mut self, name: &str) {
        self.files.remove(name);
        self.owners.remove(name);
    }

    fn owns(&self, user_id: &str, name: &str) -> bool {
        self.owners.get(name).map(String::as_str) == Some(user_id)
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

    fn add_user(&mut self, user_id: &str, limit: i64) -> bool {
        if self.capacity.contains_key(user_id) {
            return false;
        }
        self.capacity.insert(user_id.to_string(), limit);
        true
    }

    fn add_file_by(&mut self, user_id: &str, name: &str, size: i64) -> Option<i64> {
        if !self.capacity.contains_key(user_id) || self.files.contains_key(name) || size > self.remaining(user_id) {
            return None;
        }
        self.put(user_id, name, size);
        Some(self.remaining(user_id))
    }

    fn update_capacity(&mut self, user_id: &str, new_capacity: i64) -> Option<i64> {
        *self.capacity.get_mut(user_id)? = new_capacity;
        // Evict the largest file first, ties broken by reverse-lexicographic name
        while self.remaining(user_id) < 0 {
            let victim = self.files_of(user_id).into_iter().max_by_key(|name| (self.files[name], name.clone()))?;
            self.remove(&victim);
        }
        Some(self.remaining(user_id))
    }

    fn compress_file(&mut self, user_id: &str, name: &str) -> Option<i64> {
        if !self.owns(user_id, name) || name.ends_with(".compressed") {
            return None;
        }
        let size = self.files[name];
        self.remove(name);
        self.put(user_id, &format!("{name}.compressed"), size / 2);
        Some(self.remaining(user_id))
    }

    fn decompress_file(&mut self, user_id: &str, name: &str) -> Option<i64> {
        if !self.owns(user_id, name) {
            return None;
        }
        let original = name.strip_suffix(".compressed")?;
        let size = self.files[name]; // decompressing needs this much extra space
        if self.files.contains_key(original) || size > self.remaining(user_id) {
            return None;
        }
        self.remove(name);
        self.put(user_id, original, size * 2);
        Some(self.remaining(user_id))
    }
}
