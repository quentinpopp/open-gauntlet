package main

import (
	"cmp"
	"container/heap"
	"fmt"
	"maps"
	"math"
	"slices"
	"sync"
)

type server struct {
	capacity, load, handled int
}

type slot struct {
	load int
	id   string
}

// Min-heap of (load, server id); entries that no longer match are skipped
type slotHeap []slot

func (h slotHeap) Len() int      { return len(h) }
func (h slotHeap) Swap(i, j int) { h[i], h[j] = h[j], h[i] }
func (h slotHeap) Less(i, j int) bool {
	return h[i].load < h[j].load || (h[i].load == h[j].load && h[i].id < h[j].id)
}
func (h *slotHeap) Push(x any) { *h = append(*h, x.(slot)) }
func (h *slotHeap) Pop() any {
	old := *h
	last := old[len(old)-1]
	*h = old[:len(old)-1]
	return last
}

type request struct {
	serverID string
	expiry   int // math.MaxInt: never
}

type state struct {
	servers map[string]server
	active  map[string]request
	now     int
}

type LoadBalancer struct {
	// All exported methods hold this lock; the lower-case ones expect it to be held
	mu        sync.Mutex
	servers   map[string]*server
	active    map[string]request
	free      slotHeap
	now       int
	snapshots map[string]state
}

func NewLoadBalancer() *LoadBalancer {
	return &LoadBalancer{
		servers:   map[string]*server{},
		active:    map[string]request{},
		snapshots: map[string]state{},
	}
}

func (lb *LoadBalancer) server(id string) *server {
	s := lb.servers[id]
	if s == nil {
		panic("unknown server")
	}
	return s
}

func (lb *LoadBalancer) pick() *string {
	for lb.free.Len() > 0 {
		top := lb.free[0]
		if s := lb.servers[top.id]; s != nil && s.load == top.load && s.load < s.capacity {
			return &top.id
		}
		heap.Pop(&lb.free)
	}
	return nil
}

func (lb *LoadBalancer) changeLoad(id string, delta int) {
	s := lb.server(id)
	s.load += delta
	heap.Push(&lb.free, slot{s.load, id})
}

func (lb *LoadBalancer) assign(requestID string, expiry int) *string {
	if _, exists := lb.active[requestID]; exists {
		panic("already active")
	}
	id := lb.pick()
	if id == nil {
		return nil
	}
	lb.changeLoad(*id, 1)
	lb.server(*id).handled++
	lb.active[requestID] = request{*id, expiry}
	return id
}

func (lb *LoadBalancer) release(requestID string) {
	r, ok := lb.active[requestID]
	if !ok {
		panic("not active")
	}
	delete(lb.active, requestID)
	lb.changeLoad(r.serverID, -1)
}

func (lb *LoadBalancer) AddServer(serverID string, capacity int) {
	lb.mu.Lock()
	defer lb.mu.Unlock()
	if lb.servers[serverID] != nil {
		panic("server exists")
	}
	lb.servers[serverID] = &server{capacity: capacity}
	heap.Push(&lb.free, slot{0, serverID})
}

func (lb *LoadBalancer) RemoveServer(serverID string) {
	lb.mu.Lock()
	defer lb.mu.Unlock()
	lb.server(serverID)
	delete(lb.servers, serverID)
	for requestID, r := range lb.active {
		if r.serverID == serverID {
			delete(lb.active, requestID)
		}
	}
}

func (lb *LoadBalancer) Route(requestID string) *string {
	lb.mu.Lock()
	defer lb.mu.Unlock()
	return lb.assign(requestID, math.MaxInt)
}

func (lb *LoadBalancer) Complete(requestID string) {
	lb.mu.Lock()
	defer lb.mu.Unlock()
	lb.release(requestID)
}

func (lb *LoadBalancer) stats(serverID string) map[string]int {
	s := lb.server(serverID)
	return map[string]int{"capacity": s.capacity, "current_load": s.load, "total_handled": s.handled}
}

func (lb *LoadBalancer) Stats(serverID string) map[string]int {
	lb.mu.Lock()
	defer lb.mu.Unlock()
	return lb.stats(serverID)
}

func (lb *LoadBalancer) topServers(n int) []string {
	ids := slices.SortedFunc(maps.Keys(lb.servers), func(a, b string) int {
		return cmp.Or(cmp.Compare(lb.servers[b].handled, lb.servers[a].handled), cmp.Compare(a, b))
	})
	return ids[:min(n, len(ids))]
}

func (lb *LoadBalancer) TopServers(n int) []string {
	lb.mu.Lock()
	defer lb.mu.Unlock()
	return lb.topServers(n)
}

func (lb *LoadBalancer) advance(timestamp int) {
	lb.now = max(lb.now, timestamp)
	for requestID, r := range lb.active {
		if r.expiry <= lb.now {
			lb.release(requestID)
		}
	}
}

// The ttl is optional
func (lb *LoadBalancer) RouteAt(timestamp int, requestID string, ttl ...int) *string {
	lb.mu.Lock()
	defer lb.mu.Unlock()
	lb.advance(timestamp)
	expiry := math.MaxInt
	if len(ttl) > 0 {
		expiry = lb.now + ttl[0]
	}
	return lb.assign(requestID, expiry)
}

func (lb *LoadBalancer) CompleteAt(timestamp int, requestID string) {
	lb.mu.Lock()
	defer lb.mu.Unlock()
	lb.advance(timestamp)
	lb.release(requestID)
}

func (lb *LoadBalancer) StatsAt(timestamp int, serverID string) map[string]int {
	lb.mu.Lock()
	defer lb.mu.Unlock()
	lb.advance(timestamp)
	return lb.stats(serverID)
}

func (lb *LoadBalancer) TopServersAt(timestamp, n int) []string {
	lb.mu.Lock()
	defer lb.mu.Unlock()
	lb.advance(timestamp)
	return lb.topServers(n)
}

func (lb *LoadBalancer) Snapshot(timestamp int) string {
	lb.mu.Lock()
	defer lb.mu.Unlock()
	lb.advance(timestamp)
	servers := map[string]server{}
	for id, s := range lb.servers {
		servers[id] = *s
	}
	id := fmt.Sprintf("snap_%d", len(lb.snapshots)+1)
	lb.snapshots[id] = state{servers, maps.Clone(lb.active), lb.now}
	return id
}

func (lb *LoadBalancer) Restore(snapshotID string) {
	lb.mu.Lock()
	defer lb.mu.Unlock()
	saved, ok := lb.snapshots[snapshotID]
	if !ok {
		panic("unknown snapshot")
	}
	lb.active, lb.now = maps.Clone(saved.active), saved.now
	lb.servers, lb.free = map[string]*server{}, nil
	for id, s := range saved.servers {
		lb.servers[id] = &s
		heap.Push(&lb.free, slot{s.load, id})
	}
}
