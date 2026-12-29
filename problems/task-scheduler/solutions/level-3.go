package main

import "container/heap"

type task struct {
	id       string
	deadline int
	priority int
}

// Deadline first, then higher priority, then id
type taskHeap []*task

func (h taskHeap) Len() int      { return len(h) }
func (h taskHeap) Swap(i, j int) { h[i], h[j] = h[j], h[i] }
func (h taskHeap) Less(i, j int) bool {
	a, b := h[i], h[j]
	if a.deadline != b.deadline {
		return a.deadline < b.deadline
	}
	if a.priority != b.priority {
		return a.priority > b.priority
	}
	return a.id < b.id
}
func (h *taskHeap) Push(x any) { *h = append(*h, x.(*task)) }
func (h *taskHeap) Pop() any {
	old := *h
	last := old[len(old)-1]
	*h = old[:len(old)-1]
	return last
}

// Peek is the result of PeekNext
type Peek struct {
	ID       string
	Deadline int
}

type Scheduler struct {
	tasks map[string]*task
	queue taskHeap // may contain entries of cancelled or moved tasks
}

func NewScheduler() *Scheduler {
	return &Scheduler{tasks: map[string]*task{}}
}

// Lazy deletion: drop entries that are no longer their task's current one
func (s *Scheduler) top() *task {
	for s.queue.Len() > 0 {
		if t := s.queue[0]; s.tasks[t.id] == t {
			return t
		}
		heap.Pop(&s.queue)
	}
	return nil
}

func (s *Scheduler) put(t *task) {
	s.tasks[t.id] = t
	heap.Push(&s.queue, t)
}

func (s *Scheduler) add(taskID string, deadline, priority int) {
	if s.tasks[taskID] != nil {
		panic("already queued")
	}
	s.put(&task{taskID, deadline, priority})
}

func (s *Scheduler) Schedule(taskID string, deadline int) {
	s.add(taskID, deadline, 0)
}

func (s *Scheduler) ProcessDue(now int) []string {
	result := []string{}
	for t := s.top(); t != nil && t.deadline <= now; t = s.top() {
		heap.Pop(&s.queue)
		delete(s.tasks, t.id)
		result = append(result, t.id)
	}
	return result
}

func (s *Scheduler) PendingCount() int {
	return len(s.tasks)
}

func (s *Scheduler) queued(taskID string) *task {
	t := s.tasks[taskID]
	if t == nil {
		panic("not queued")
	}
	return t
}

func (s *Scheduler) Cancel(taskID string) {
	s.queued(taskID)
	delete(s.tasks, taskID)
}

func (s *Scheduler) PeekNext() *Peek {
	if t := s.top(); t != nil {
		return &Peek{t.id, t.deadline}
	}
	return nil
}

func (s *Scheduler) TasksDueBy(now int) int {
	count := 0
	for _, t := range s.tasks {
		if t.deadline <= now {
			count++
		}
	}
	return count
}

func (s *Scheduler) Reschedule(taskID string, newDeadline int) {
	priority := s.queued(taskID).priority
	s.put(&task{taskID, newDeadline, priority})
}

func (s *Scheduler) ScheduleWithPriority(taskID string, deadline, priority int) {
	s.add(taskID, deadline, priority)
}
