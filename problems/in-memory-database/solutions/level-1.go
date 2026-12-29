package main

type entry struct {
	value string
}

type InMemoryDatabase struct {
	data map[string]map[string]entry
}

func NewInMemoryDatabase() *InMemoryDatabase {
	return &InMemoryDatabase{data: map[string]map[string]entry{}}
}

func (db *InMemoryDatabase) put(key, field string, e entry) {
	if db.data[key] == nil {
		db.data[key] = map[string]entry{}
	}
	db.data[key][field] = e
}

func (db *InMemoryDatabase) Set(key, field, value string) {
	db.put(key, field, entry{value: value})
}

func (db *InMemoryDatabase) Get(key, field string) *string {
	if e, ok := db.data[key][field]; ok {
		return &e.value
	}
	return nil
}

func (db *InMemoryDatabase) Delete(key, field string) bool {
	_, ok := db.data[key][field]
	delete(db.data[key], field)
	return ok
}
