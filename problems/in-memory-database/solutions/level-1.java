import java.util.*;

class InMemoryDatabase {
    private record Entry(String value) {}

    private final Map<String, Map<String, Entry>> data = new HashMap<>();

    private void put(String key, String field, Entry entry) {
        data.computeIfAbsent(key, k -> new HashMap<>()).put(field, entry);
    }

    private Entry entry(String key, String field) {
        return data.getOrDefault(key, Map.of()).get(field);
    }

    public void set(String key, String field, String value) {
        put(key, field, new Entry(value));
    }

    public String get(String key, String field) {
        Entry entry = entry(key, field);
        return entry == null ? null : entry.value();
    }

    public boolean delete(String key, String field) {
        Map<String, Entry> fields = data.get(key);
        return fields != null && fields.remove(field) != null;
    }
}
