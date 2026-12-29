package main

import (
	"maps"
	"slices"
	"strings"
)

type entry struct {
	value  string
	expiry *int // nil means the field never expires
}

func (e entry) isAlive(timestamp *int) bool {
	return e.expiry == nil || timestamp == nil || *timestamp < *e.expiry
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

func (db *InMemoryDatabase) format(key, prefix string, timestamp *int) string {
	var parts []string
	for _, field := range slices.Sorted(maps.Keys(db.data[key])) {
		e := db.data[key][field]
		if !e.isAlive(timestamp) {
			continue
		}
		if strings.HasPrefix(field, prefix) {
			parts = append(parts, field+"("+e.value+")")
		}
	}
	return strings.Join(parts, ", ")
}

func (db *InMemoryDatabase) Scan(key string) string {
	return db.format(key, "", nil)
}

func (db *InMemoryDatabase) ScanByPrefix(key, prefix string) string {
	return db.format(key, prefix, nil)
}

func (db *InMemoryDatabase) SetAt(key, field, value string, timestamp int) {
	db.put(key, field, entry{value: value})
}

func (db *InMemoryDatabase) SetAtWithTtl(key, field, value string, timestamp, ttl int) {
	expiry := timestamp + ttl
	db.put(key, field, entry{value: value, expiry: &expiry})
}

func (db *InMemoryDatabase) GetAt(key, field string, timestamp int) *string {
	if e, ok := db.data[key][field]; ok && e.isAlive(&timestamp) {
		return &e.value
	}
	return nil
}

func (db *InMemoryDatabase) DeleteAt(key, field string, timestamp int) bool {
	return db.GetAt(key, field, timestamp) != nil && db.Delete(key, field)
}

func (db *InMemoryDatabase) ScanAt(key string, timestamp int) string {
	return db.format(key, "", &timestamp)
}

func (db *InMemoryDatabase) ScanByPrefixAt(key, prefix string, timestamp int) string {
	return db.format(key, prefix, &timestamp)
}
