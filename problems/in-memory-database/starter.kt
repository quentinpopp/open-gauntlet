// Test cases use snake_case names (see the level description); both
// add_file and addFile style method names are accepted.
// Later levels may add arguments: give new parameters default values.

/** A key-field-value store. Each string key holds multiple (field, value) pairs. */
class InMemoryDatabase {
    /** Insert or update a field in the record at key. */
    fun set(key: String, field: String, value: String) {
        TODO()
    }

    /** Return the value of field in the record at key, or null if not found. */
    fun get(key: String, field: String): String? {
        TODO()
    }

    /** Remove field from the record at key. Returns true if deleted, false if not found. */
    fun delete(key: String, field: String): Boolean {
        TODO()
    }
}
