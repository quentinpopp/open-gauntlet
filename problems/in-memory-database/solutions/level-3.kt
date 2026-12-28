// expiry == null means the field never expires
data class Entry(val value: String, val expiry: Int? = null) {
    fun isAlive(timestamp: Int?) = expiry == null || timestamp == null || timestamp < expiry
}

class InMemoryDatabase {
    private val data = mutableMapOf<String, MutableMap<String, Entry>>()

    private fun put(key: String, field: String, entry: Entry) {
        data.getOrPut(key) { mutableMapOf() }[field] = entry
    }

    private fun format(key: String, prefix: String, timestamp: Int? = null): String =
        data[key].orEmpty()
            .filter { (field, entry) -> field.startsWith(prefix) && entry.isAlive(timestamp) }
            .toSortedMap()
            .entries.joinToString(", ") { "${it.key}(${it.value.value})" }

    fun set(key: String, field: String, value: String) = put(key, field, Entry(value))

    fun get(key: String, field: String): String? = data[key]?.get(field)?.value

    fun delete(key: String, field: String): Boolean = data[key]?.remove(field) != null

    fun scan(key: String): String = format(key, "")

    fun scanByPrefix(key: String, prefix: String): String = format(key, prefix)

    fun setAt(key: String, field: String, value: String, timestamp: Int) = put(key, field, Entry(value))

    fun setAtWithTtl(key: String, field: String, value: String, timestamp: Int, ttl: Int) =
        put(key, field, Entry(value, timestamp + ttl))

    fun getAt(key: String, field: String, timestamp: Int): String? =
        data[key]?.get(field)?.takeIf { it.isAlive(timestamp) }?.value

    fun deleteAt(key: String, field: String, timestamp: Int): Boolean =
        getAt(key, field, timestamp) != null && delete(key, field)

    fun scanAt(key: String, timestamp: Int): String = format(key, "", timestamp)

    fun scanByPrefixAt(key: String, prefix: String, timestamp: Int): String = format(key, prefix, timestamp)
}
