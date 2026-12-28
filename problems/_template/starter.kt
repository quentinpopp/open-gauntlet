// Test cases use snake_case names (see the level description); both
// add_file and addFile style method names are accepted.
// Later levels may add arguments: give new parameters default values.

/** A key-value store where every value is associated with a timestamp. */
class TemporalKVStore {
    /** Store a value for the key at the given timestamp. */
    fun set(key: String, value: Any, timestamp: Int) {
        TODO()
    }

    /** Return the value with the largest timestamp <= the query timestamp. */
    fun get(key: String, timestamp: Int): Any? {
        TODO()
    }

    /** Remove the entry at the exact key + timestamp. Returns true if removed. */
    fun delete(key: String, timestamp: Int): Boolean {
        TODO()
    }
}
