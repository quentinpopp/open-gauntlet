// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: make them optional.

/** A key-field-value store: each key holds multiple (field, value) pairs. */
class InMemoryDatabase {
    /** Insert or update a field in the record at key. */
    set(key: string, field: string, value: string): void {
        throw new TypeError("not implemented");
    }

    /** The value of field in the record at key, or null if not found. */
    get(key: string, field: string): string | null {
        throw new TypeError("not implemented");
    }

    /** Remove a field. Returns true if deleted, false if not found. */
    delete(key: string, field: string): boolean {
        throw new TypeError("not implemented");
    }
}
