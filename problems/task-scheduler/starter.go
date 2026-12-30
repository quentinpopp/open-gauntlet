// Method names and types must match: the tests call them directly.
// Later levels may add arguments: declare them variadic (timestamp ...int).

package main

// Peek is what PeekNext returns (nil if nothing is queued).
type Peek struct {
	ID       string
	Deadline int
}

// Scheduler: Task Scheduler
type Scheduler struct {
}

func NewScheduler() *Scheduler {
	return &Scheduler{}
}

// ---- Level 1 ----
func (s *Scheduler) Schedule(taskID string, deadline int) {
	panic("not implemented")
}

func (s *Scheduler) ProcessDue(now int) []string {
	panic("not implemented")
}

func (s *Scheduler) PendingCount() int {
	panic("not implemented")
}

// ---- Level 2 ----
func (s *Scheduler) Cancel(taskID string) {
	panic("not implemented")
}

func (s *Scheduler) PeekNext() *Peek {
	panic("not implemented")
}

func (s *Scheduler) TasksDueBy(now int) int {
	panic("not implemented")
}

// ---- Level 3 ----
func (s *Scheduler) Reschedule(taskID string, newDeadline int) {
	panic("not implemented")
}

func (s *Scheduler) ScheduleWithPriority(taskID string, deadline int, priority int) {
	panic("not implemented")
}
