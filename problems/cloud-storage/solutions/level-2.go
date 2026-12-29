package main

import (
	"sort"
	"strings"
)

type CloudStorage struct {
	files map[string]int // name -> size
}

func NewCloudStorage() *CloudStorage {
	return &CloudStorage{
		files: map[string]int{},
	}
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
