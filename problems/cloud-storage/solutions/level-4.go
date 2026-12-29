package main

import (
	"sort"
	"strings"
)

type CloudStorage struct {
	files    map[string]int    // name -> size
	owners   map[string]string // name -> userID
	capacity map[string]int    // userID -> capacity
}

func NewCloudStorage() *CloudStorage {
	return &CloudStorage{
		files:    map[string]int{},
		owners:   map[string]string{},
		capacity: map[string]int{},
	}
}

func (s *CloudStorage) filesOf(userID string) []string {
	var names []string
	for name, owner := range s.owners {
		if owner == userID {
			names = append(names, name)
		}
	}
	return names
}

func (s *CloudStorage) remaining(userID string) int {
	free := s.capacity[userID]
	for _, name := range s.filesOf(userID) {
		free -= s.files[name]
	}
	return free
}

func (s *CloudStorage) AddFile(name string, size int) bool {
	if _, exists := s.files[name]; exists {
		return false
	}
	s.files[name] = size
	return true
}

func (s *CloudStorage) GetFileSize(name string) *int {
	if size, ok := s.files[name]; ok {
		return &size
	}
	return nil
}

func (s *CloudStorage) CopyFile(nameFrom, nameTo string) bool {
	size, ok := s.files[nameFrom]
	if ok {
		s.files[nameTo] = size
	}
	return ok
}

func (s *CloudStorage) FindFile(prefix, suffix string) []string {
	names := []string{}
	for name := range s.files {
		if strings.HasPrefix(name, prefix) && strings.HasSuffix(name, suffix) {
			names = append(names, name)
		}
	}
	sort.Slice(names, func(i, j int) bool {
		a, b := names[i], names[j]
		if s.files[a] != s.files[b] {
			return s.files[a] > s.files[b]
		}
		return a < b
	})
	return names[:min(10, len(names))]
}

func (s *CloudStorage) AddUser(userID string, limit int) bool {
	if _, exists := s.capacity[userID]; exists {
		return false
	}
	s.capacity[userID] = limit
	return true
}

func (s *CloudStorage) AddFileBy(userID, name string, size int) *int {
	if _, ok := s.capacity[userID]; !ok {
		return nil
	}
	if _, exists := s.files[name]; exists || size > s.remaining(userID) {
		return nil
	}
	s.files[name] = size
	s.owners[name] = userID
	free := s.remaining(userID)
	return &free
}

func (s *CloudStorage) UpdateCapacity(userID string, newCapacity int) *int {
	if _, ok := s.capacity[userID]; !ok {
		return nil
	}
	s.capacity[userID] = newCapacity
	// Evict the largest file first, ties broken by reverse-lexicographic name
	for s.remaining(userID) < 0 {
		victim := ""
		for i, name := range s.filesOf(userID) {
			if i == 0 || s.files[name] > s.files[victim] || (s.files[name] == s.files[victim] && name > victim) {
				victim = name
			}
		}
		delete(s.files, victim)
		delete(s.owners, victim)
	}
	free := s.remaining(userID)
	return &free
}

func (s *CloudStorage) CompressFile(userID, name string) *int {
	if s.owners[name] != userID || strings.HasSuffix(name, ".compressed") {
		return nil
	}
	size := s.files[name]
	delete(s.files, name)
	delete(s.owners, name)
	s.files[name+".compressed"] = size / 2
	s.owners[name+".compressed"] = userID
	free := s.remaining(userID)
	return &free
}

func (s *CloudStorage) DecompressFile(userID, name string) *int {
	if s.owners[name] != userID || !strings.HasSuffix(name, ".compressed") {
		return nil
	}
	original := strings.TrimSuffix(name, ".compressed")
	size := s.files[name] // decompressing needs this much extra space
	if _, exists := s.files[original]; exists || size > s.remaining(userID) {
		return nil
	}
	delete(s.files, name)
	delete(s.owners, name)
	s.files[original] = size * 2
	s.owners[original] = userID
	free := s.remaining(userID)
	return &free
}
