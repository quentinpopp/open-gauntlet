package main

import (
	"maps"
	"slices"
)

type EventStore struct {
	streams map[string][]map[string]any
}

func NewEventStore() *EventStore {
	return &EventStore{
		streams: map[string][]map[string]any{},
	}
}

func merge(events []map[string]any) map[string]any {
	state := map[string]any{}
	for _, event := range events {
		maps.Copy(state, event["data"].(map[string]any))
	}
	return state
}

func (s *EventStore) Append(streamID, eventType string, data map[string]any) int {
	position := len(s.streams[streamID])
	s.streams[streamID] = append(s.streams[streamID],
		map[string]any{"position": position, "event_type": eventType, "data": data})
	return position
}

func (s *EventStore) GetEvents(streamID string) []map[string]any {
	return s.streams[streamID]
}

func (s *EventStore) GetCurrentState(streamID string) map[string]any {
	return merge(s.streams[streamID])
}

func (s *EventStore) ListStreams() []string {
	return slices.Sorted(maps.Keys(s.streams))
}
