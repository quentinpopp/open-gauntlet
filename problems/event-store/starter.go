// Test cases use snake_case names (see the level description); the methods
// are PascalCase here. Later levels may add arguments: declare them variadic
// (timestamp ...int). Return nil where the level says None.

package main

// EventStore: An append-only event log with state projection (last write wins per key).
type EventStore struct {
}

func NewEventStore() *EventStore {
	return &EventStore{}
}

// Append: Append an event to a stream. Returns the 0-indexed position.
func (e *EventStore) Append(streamID string, eventType string, data map[string]any) int {
	panic("not implemented")
}

// GetEvents: All events of the stream, ordered by position (keys: position, event_type, data).
func (e *EventStore) GetEvents(streamID string) []map[string]any {
	panic("not implemented")
}

// GetCurrentState: Merge all event data of the stream in order.
func (e *EventStore) GetCurrentState(streamID string) map[string]any {
	panic("not implemented")
}

// ListStreams: A sorted list of all stream IDs.
func (e *EventStore) ListStreams() []string {
	panic("not implemented")
}
