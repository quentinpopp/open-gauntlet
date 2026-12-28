class CloudStorage {
    private val files = mutableMapOf<String, Int>()     // name -> size
    private val owners = mutableMapOf<String, String>() // name -> userId
    private val capacity = mutableMapOf<String, Int>()  // userId -> capacity

    private fun filesOf(userId: String) = owners.filterValues { it == userId }.keys
    private fun used(userId: String) = filesOf(userId).sumOf { files.getValue(it) }
    private fun remaining(userId: String) = capacity.getValue(userId) - used(userId)

    fun addFile(name: String, size: Int): Boolean {
        if (name in files) return false
        files[name] = size
        return true
    }

    fun getFileSize(name: String): Int? = files[name]

    fun copyFile(nameFrom: String, nameTo: String): Boolean {
        files[nameTo] = files[nameFrom] ?: return false
        return true
    }

    fun findFile(prefix: String, suffix: String): List<String> =
        files.keys
            .filter { it.startsWith(prefix) && it.endsWith(suffix) }
            .sortedWith(compareByDescending<String> { files[it] }.thenBy { it })
            .take(10)

    fun addUser(userId: String, limit: Int): Boolean {
        if (userId in capacity) return false
        capacity[userId] = limit
        return true
    }

    fun addFileBy(userId: String, name: String, size: Int): Int? {
        if (userId !in capacity || name in files || size > remaining(userId)) return null
        files[name] = size
        owners[name] = userId
        return remaining(userId)
    }

    fun updateCapacity(userId: String, newCapacity: Int): Int? {
        if (userId !in capacity) return null
        // Evict the largest file first, ties broken by reverse-lexicographic name
        while (used(userId) > newCapacity) {
            val victim = filesOf(userId)
                .sortedWith(compareByDescending<String> { files[it] }.thenByDescending { it })
                .first()
            files.remove(victim)
            owners.remove(victim)
        }
        capacity[userId] = newCapacity
        return remaining(userId)
    }

    fun compressFile(userId: String, name: String): Int? {
        if (owners[name] != userId || name.endsWith(".compressed")) return null
        val size = files.getValue(name)
        files.remove(name)
        owners.remove(name)
        files["$name.compressed"] = size / 2
        owners["$name.compressed"] = userId
        return remaining(userId)
    }

    fun decompressFile(userId: String, name: String): Int? {
        if (owners[name] != userId || !name.endsWith(".compressed")) return null
        val original = name.removeSuffix(".compressed")
        val size = files.getValue(name) // decompressing needs this much extra space
        if (original in files || size > remaining(userId)) return null
        files.remove(name)
        owners.remove(name)
        files[original] = size * 2
        owners[original] = userId
        return remaining(userId)
    }
}
