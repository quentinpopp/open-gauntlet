import java.util.*;

class CloudStorage {
    private final Map<String, Integer> files = new HashMap<>(); // name -> size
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
}
