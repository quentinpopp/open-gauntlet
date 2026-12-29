// Test cases use snake_case names (see the level description); the methods
// are PascalCase here. Later levels may add arguments: declare them variadic
// (timestamp ...int). Return nil where the level says None.

package main

// InMemoryDatabase: A key-field-value store: each key holds multiple (field, value) pairs.
type InMemoryDatabase struct {
}

func NewInMemoryDatabase() *InMemoryDatabase {
	return &InMemoryDatabase{}
}

// Set: Insert or update a field in the record at key.
func (i *InMemoryDatabase) Set(key string, field string, value string) {
	panic("not implemented")
}

// Get: The value of field in the record at key, or null if not found.
func (i *InMemoryDatabase) Get(key string, field string) *string {
	panic("not implemented")
}

// Delete: Remove a field. Returns true if deleted, false if not found.
func (i *InMemoryDatabase) Delete(key string, field string) bool {
	panic("not implemented")
}
