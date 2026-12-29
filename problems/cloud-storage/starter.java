// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: add overloads for them,
// and use Integer where a value can be null.

/** A flat file storage system. Files have names and sizes and share one namespace. */
class CloudStorage {
    /** Add a file. Returns true if added, false if the name already exists. */
    public boolean addFile(String name, int size) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** Return the file size, or null if not found. */
    public Integer getFileSize(String name) {
        throw new UnsupportedOperationException("not implemented");
    }

    /** Copy a file. Returns false if the source doesn't exist. */
    public boolean copyFile(String nameFrom, String nameTo) {
        throw new UnsupportedOperationException("not implemented");
    }
}
