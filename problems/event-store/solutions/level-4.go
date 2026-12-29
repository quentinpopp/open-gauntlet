package main

import (
	"maps"
	"slices"
)

type snapshot struct {
	version int
	state   map[string]any
}

type EventStore struct {
	streams    map[string][]map[string]any
	snapshots  map[string][]snapshot
	aggregates map[string][]string // name -> stream IDs
}

func NewEventStore() *EventStore {
	return &EventStore{
		streams:    map[string][]map[string]any{},
		snapshots:  map[string][]snapshot{},
		aggregates: map[string][]string{},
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
	return s.GetStateAt(streamID, len(s.streams[streamID])-1)
}

func (s *EventStore) ListStreams() []string {
	return slices.Sorted(maps.Keys(s.streams))
}

func (s *EventStore) GetEventsFrom(streamID string, fromPosition int) []map[string]any {
	events := s.streams[streamID]
	return events[min(fromPosition, len(events)):]
}

// Start from the newest usable snapshot and replay only the events after it
func (s *EventStore) GetStateAt(streamID string, version int) map[string]any {
	start := snapshot{version: -1}
	for _, candidate := range s.snapshots[streamID] {
		if candidate.version <= version {
			start = candidate
		}
	}
	events := s.streams[streamID]
	end := min(version+1, len(events))
	state := merge(events[min(start.version+1, end):end])
	for key, value := range start.state {
		if _, newer := state[key]; !newer {
			state[key] = value
		}
	}
	return state
}

func (s *EventStore) CountEvents(streamID string) int {
	return len(s.streams[streamID])
}

func (s *EventStore) GetEvent(streamID string, position int) map[string]any {
	events := s.streams[streamID]
	if position < 0 || position >= len(events) {
		return nil
	}
	return events[position]
}

func (s *EventStore) CreateSnapshot(streamID string) *int {
	if _, ok := s.streams[streamID]; !ok {
		return nil
	}
	version := len(s.streams[streamID]) - 1
	s.snapshots[streamID] = append(s.snapshots[streamID], snapshot{version, merge(s.streams[streamID])})
	return &version
}

func (s *EventStore) CreateAggregate(name string, streamIDs []string) bool {
	if _, exists := s.aggregates[name]; exists {
		return false
	}
	s.aggregates[name] = slices.Clone(streamIDs)
	return true
}

func (s *EventStore) GetAggregate(name string) map[string]any {
	streamIDs, ok := s.aggregates[name]
	if !ok {
		return nil
	}
	var events []map[string]any
	for _, id := range slices.Sorted(slices.Values(streamIDs)) {
		events = append(events, s.streams[id]...)
	}
	return merge(events)
}

func (s *EventStore) GetEventCountByType(eventType string) int {
	count := 0
	for _, stream := range s.streams {
		for _, event := range stream {
			if event["event_type"] == eventType {
				count++
			}
		}
	}
	return count
}

func (s *EventStore) ReplayFrom(streamID string, fromPosition int) []map[string]any {
	if _, ok := s.streams[streamID]; !ok {
		return nil
	}
	return s.GetEventsFrom(streamID, fromPosition)
}
