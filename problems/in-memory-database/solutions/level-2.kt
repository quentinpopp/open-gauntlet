class InMemoryDatabase {
    private val data = mutableMapOf<String, MutableMap<String, String>>() // key -> field -> value

    fun set(key: String, field: String, value: String) {
        data.getOrPut(key) { mutableMapOf() }[field] = value
    }

    fun get(key: String, field: String): String? = data[key]?.get(field)

    fun delete(key: String, field: String): Boolean = data[key]?.remove(field) != null

    private fun format(key: String, prefix: String): String =
        data[key].orEmpty()
            .filterKeys { it.startsWith(prefix) }
            .toSortedMap()
            .entries.joinToString(", ") { "${it.key}(${it.value})" }

    fun scan(key: String): String = format(key, "")

    fun scanByPrefix(key: String, prefix: String): String = format(key, prefix)
}
