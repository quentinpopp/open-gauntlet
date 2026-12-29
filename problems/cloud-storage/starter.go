// Test cases use snake_case names (see the level description); the methods
// are PascalCase here. Later levels may add arguments: declare them variadic
// (timestamp ...int). Return nil where the level says None.

package main

// CloudStorage: A flat file storage system. Files have names and sizes and share one namespace.
type CloudStorage struct {
}

func NewCloudStorage() *CloudStorage {
	return &CloudStorage{}
}

// AddFile: Add a file. Returns true if added, false if the name already exists.
func (c *CloudStorage) AddFile(name string, size int) bool {
	panic("not implemented")
}

// GetFileSize: Return the file size, or null if not found.
func (c *CloudStorage) GetFileSize(name string) *int {
	panic("not implemented")
}

// CopyFile: Copy a file. Returns false if the source doesn't exist.
func (c *CloudStorage) CopyFile(nameFrom string, nameTo string) bool {
	panic("not implemented")
}
