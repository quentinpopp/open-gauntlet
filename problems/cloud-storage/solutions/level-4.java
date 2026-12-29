import java.util.*;

class CloudStorage {
    private final Map<String, Integer> files = new HashMap<>(); // name -> size
    private final Map<String, String> owners = new HashMap<>(); // name -> userId
    private final Map<String, Integer> capacity = new HashMap<>(); // userId -> capacity

    private List<String> filesOf(String userId) {
        return owners.entrySet().stream().filter(e -> e.getValue().equals(userId)).map(Map.Entry::getKey).toList();
    }

    private int used(String userId) {
        return filesOf(userId).stream().mapToInt(files::get).sum();
    }

    private int remaining(String userId) {
        return capacity.get(userId) - used(userId);
    }

    public boolean addFile(String name, int size) {
        return files.putIfAbsent(name, size) == null;
    }

    public Integer getFileSize(String name) {
        return files.get(name);
    }

    public boolean copyFile(String nameFrom, String nameTo) {
        Integer size = files.get(nameFrom);
        if (size == null) return false;
        files.put(nameTo, size);
        return true;
    }

    public List<String> findFile(String prefix, String suffix) {
        return files.keySet().stream()
            .filter(name -> name.startsWith(prefix) && name.endsWith(suffix))
            .sorted(Comparator.<String>comparingInt(files::get).reversed().thenComparing(Comparator.naturalOrder()))
            .limit(10)
            .toList();
    }

    public boolean addUser(String userId, int limit) {
        return capacity.putIfAbsent(userId, limit) == null;
    }

    public Integer addFileBy(String userId, String name, int size) {
        if (!capacity.containsKey(userId) || files.containsKey(name) || size > remaining(userId)) return null;
        files.put(name, size);
        owners.put(name, userId);
        return remaining(userId);
    }

    public Integer updateCapacity(String userId, int newCapacity) {
        if (!capacity.containsKey(userId)) return null;
        // Evict the largest file first, ties broken by reverse-lexicographic name
        while (used(userId) > newCapacity) {
            String victim = filesOf(userId).stream()
                .max(Comparator.<String>comparingInt(files::get).thenComparing(Comparator.naturalOrder()))
                .orElseThrow();
            files.remove(victim);
            owners.remove(victim);
        }
        capacity.put(userId, newCapacity);
        return remaining(userId);
    }

    public Integer compressFile(String userId, String name) {
        if (!userId.equals(owners.get(name)) || name.endsWith(".compressed")) return null;
        int size = files.remove(name);
        owners.remove(name);
        files.put(name + ".compressed", size / 2);
        owners.put(name + ".compressed", userId);
        return remaining(userId);
    }

    public Integer decompressFile(String userId, String name) {
        if (!userId.equals(owners.get(name)) || !name.endsWith(".compressed")) return null;
        String original = name.substring(0, name.length() - ".compressed".length());
        int size = files.get(name); // decompressing needs this much extra space
        if (files.containsKey(original) || size > remaining(userId)) return null;
        files.remove(name);
        owners.remove(name);
        files.put(original, size * 2);
        owners.put(original, userId);
        return remaining(userId);
    }
}
