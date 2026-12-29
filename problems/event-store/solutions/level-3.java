import java.util.*;

class EventStore {
    private final Map<String, List<Map<String, Object>>> streams = new HashMap<>();
    private record Snapshot(int version, Map<String, Object> state) {}

    private final Map<String, List<Snapshot>> snapshots = new HashMap<>();

    private List<Map<String, Object>> events(String streamId) {
        return streams.getOrDefault(streamId, List.of());
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> merge(List<Map<String, Object>> events) {
        Map<String, Object> state = new HashMap<>();
        for (Map<String, Object> event : events) state.putAll((Map<String, Object>) event.get("data"));
        return state;
    }

    public int append(String streamId, String eventType, Map<String, Object> data) {
        List<Map<String, Object>> stream = streams.computeIfAbsent(streamId, id -> new ArrayList<>());
        stream.add(Map.of("position", stream.size(), "event_type", eventType, "data", data));
        return stream.size() - 1;
    }

    public List<Map<String, Object>> getEvents(String streamId) {
        return events(streamId);
    }

    public Map<String, Object> getCurrentState(String streamId) {
        return getStateAt(streamId, events(streamId).size() - 1);
    }

    public List<String> listStreams() {
        return streams.keySet().stream().sorted().toList();
    }

    public List<Map<String, Object>> getEventsFrom(String streamId, int fromPosition) {
        List<Map<String, Object>> events = events(streamId);
        return events.subList(Math.min(fromPosition, events.size()), events.size());
    }

    // Start from the newest usable snapshot and replay only the events after it
    public Map<String, Object> getStateAt(String streamId, int version) {
        Snapshot start = new Snapshot(-1, Map.of());
        for (Snapshot snapshot : snapshots.getOrDefault(streamId, List.of())) {
            if (snapshot.version() <= version) start = snapshot;
        }
        List<Map<String, Object>> events = events(streamId);
        int end = Math.min(version + 1, events.size());
        Map<String, Object> state = new HashMap<>(start.state());
        state.putAll(merge(events.subList(Math.min(start.version() + 1, end), end)));
        return state;
    }

    public int countEvents(String streamId) {
        return events(streamId).size();
    }

    public Map<String, Object> getEvent(String streamId, int position) {
        List<Map<String, Object>> events = events(streamId);
        return position >= 0 && position < events.size() ? events.get(position) : null;
    }

    public Integer createSnapshot(String streamId) {
        if (!streams.containsKey(streamId)) return null;
        int version = events(streamId).size() - 1;
        snapshots.computeIfAbsent(streamId, id -> new ArrayList<>())
            .add(new Snapshot(version, merge(events(streamId))));
        return version;
    }
}
