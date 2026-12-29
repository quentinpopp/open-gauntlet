import java.util.*;

class EventStore {
    private final Map<String, List<Map<String, Object>>> streams = new HashMap<>();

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
        return merge(events(streamId));
    }

    public List<String> listStreams() {
        return streams.keySet().stream().sorted().toList();
    }
}
