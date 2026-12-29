package main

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
