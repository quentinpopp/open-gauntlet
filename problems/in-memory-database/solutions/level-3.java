import java.util.*;
import java.util.stream.Collectors;

class InMemoryDatabase {
    // expiry == null means the field never expires
    private record Entry(String value, Integer expiry) {
        boolean isAlive(Integer timestamp) {
            return expiry == null || timestamp == null || timestamp < expiry;
        }
    }

    private final Map<String, Map<String, Entry>> data = new HashMap<>();

    private void put(String key, String field, Entry entry) {
        data.computeIfAbsent(key, k -> new HashMap<>()).put(field, entry);
    }

    private Entry entry(String key, String field) {
        return data.getOrDefault(key, Map.of()).get(field);
    }

    public void set(String key, String field, String value) {
        put(key, field, new Entry(value, null));
    }

    public String get(String key, String field) {
        Entry entry = entry(key, field);
        return entry == null ? null : entry.value();
    }

    public boolean delete(String key, String field) {
        Map<String, Entry> fields = data.get(key);
        return fields != null && fields.remove(field) != null;
    }

    private String format(String key, String prefix, Integer timestamp) {
        return new TreeMap<>(data.getOrDefault(key, Map.of())).entrySet().stream()
            .filter(e -> e.getKey().startsWith(prefix) && e.getValue().isAlive(timestamp))
            .map(e -> e.getKey() + "(" + e.getValue().value() + ")")
            .collect(Collectors.joining(", "));
    }

    public String scan(String key) {
        return format(key, "", null);
    }

    public String scanByPrefix(String key, String prefix) {
        return format(key, prefix, null);
    }

    public void setAt(String key, String field, String value, int timestamp) {
        put(key, field, new Entry(value, null));
    }

    public void setAtWithTtl(String key, String field, String value, int timestamp, int ttl) {
        put(key, field, new Entry(value, timestamp + ttl));
    }

    public String getAt(String key, String field, int timestamp) {
        Entry entry = entry(key, field);
        return entry != null && entry.isAlive(timestamp) ? entry.value() : null;
    }

    public boolean deleteAt(String key, String field, int timestamp) {
        return getAt(key, field, timestamp) != null && delete(key, field);
    }

    public String scanAt(String key, int timestamp) {
        return format(key, "", timestamp);
    }

    public String scanByPrefixAt(String key, String prefix, int timestamp) {
        return format(key, prefix, timestamp);
    }
}
