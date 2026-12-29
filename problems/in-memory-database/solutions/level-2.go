package main

import (
	"maps"
	"slices"
	"strings"
)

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

func (db *InMemoryDatabase) format(key, prefix string) string {
	var parts []string
	for _, field := range slices.Sorted(maps.Keys(db.data[key])) {
		e := db.data[key][field]
		if strings.HasPrefix(field, prefix) {
			parts = append(parts, field+"("+e.value+")")
		}
	}
	return strings.Join(parts, ", ")
}

func (db *InMemoryDatabase) Scan(key string) string {
	return db.format(key, "")
}

func (db *InMemoryDatabase) ScanByPrefix(key, prefix string) string {
	return db.format(key, prefix)
}
