// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: add overloads for them,
// and use Integer where a value can be null.

/** A key-field-value store: each key holds multiple (field, value) pairs. */
class InMemoryDatabase {
    /** Insert or update a field in the record at key. */
    public void set(String key, String field, String value) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** The value of field in the record at key, or null if not found. */
    public String get(String key, String field) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** Remove a field. Returns true if deleted, false if not found. */
    public boolean delete(String key, String field) {
        throw new UnsupportedOperationException("not implemented");
    }
}
