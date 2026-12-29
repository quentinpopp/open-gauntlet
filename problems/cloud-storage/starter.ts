// Test cases use snake_case names (see the level description); the methods
// are camelCase here. Later levels may add arguments: make them optional.

/** A flat file storage system. Files have names and sizes and share one namespace. */
class CloudStorage {
    /** Add a file. Returns true if added, false if the name already exists. */
    addFile(name: string, size: number): boolean {
        throw new TypeError("not implemented");
    }

    /** Return the file size, or null if not found. */
    getFileSize(name: string): number | null {
        throw new TypeError("not implemented");
    }

    /** Copy a file. Returns false if the source doesn't exist. */
    copyFile(nameFrom: string, nameTo: string): boolean {
        throw new TypeError("not implemented");
    }
}
