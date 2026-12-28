// Test cases use snake_case names (see the level description); both
// add_file and addFile style method names are accepted.
// Later levels may add arguments: give new parameters default values.

/** A flat file storage system. Files have names and sizes, all sharing a single namespace. */
class CloudStorage {
    /** Add a file. Returns true if added, false if the name already exists. */
    fun addFile(name: String, size: Int): Boolean {
        TODO()
    }

    /** Return the file size, or null if not found. */
    fun getFileSize(name: String): Int? {
        TODO()
    }

    /** Copy a file. Returns true on success, false if the source does not exist. */
    fun copyFile(nameFrom: String, nameTo: String): Boolean {
        TODO()
    }
}
