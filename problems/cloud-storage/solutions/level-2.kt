class CloudStorage {
    private val files = mutableMapOf<String, Int>() // name -> size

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
}
