// Method names and types must match: the tests call them directly.
// Panic where the level says RuntimeError.
// Test cases use snake_case names (see the level description); the methods
// are PascalCase here. Later levels may add arguments: declare them variadic
// (timestamp ...int). Return nil where the level says None.

package main

// LoadBalancer: Load Balancer
type LoadBalancer struct {
}

func NewLoadBalancer() *LoadBalancer {
	return &LoadBalancer{}
}

// ---- Level 1 ----
func (l *LoadBalancer) AddServer(serverID string, capacity int) {
	panic("not implemented")
}

func (l *LoadBalancer) RemoveServer(serverID string) {
	panic("not implemented")
}

func (l *LoadBalancer) Route(requestID string) *string {
	panic("not implemented")
}

func (l *LoadBalancer) Complete(requestID string) {
	panic("not implemented")
}

// ---- Level 2 ----
func (l *LoadBalancer) Stats(serverID string) map[string]int {
	panic("not implemented")
}

func (l *LoadBalancer) TopServers(n int) []string {
	panic("not implemented")
}

// ---- Level 3 ----
func (l *LoadBalancer) RouteAt(timestamp int, requestID string, ttl ...int) *string {
	panic("not implemented")
}

func (l *LoadBalancer) CompleteAt(timestamp int, requestID string) {
	panic("not implemented")
}

func (l *LoadBalancer) StatsAt(timestamp int, serverID string) map[string]int {
	panic("not implemented")
}

func (l *LoadBalancer) TopServersAt(timestamp int, n int) []string {
	panic("not implemented")
}

// ---- Level 4 ----
func (l *LoadBalancer) Snapshot(timestamp int) string {
	panic("not implemented")
}

func (l *LoadBalancer) Restore(snapshotID string) {
	panic("not implemented")
}
