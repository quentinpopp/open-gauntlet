// Later levels may add arguments: declare them variadic (timestamp ...int).

package main

// PayrollTracker: Track worker check-in and check-out times.
type PayrollTracker struct {
}

func NewPayrollTracker() *PayrollTracker {
	return &PayrollTracker{}
}

// AddWorker: Register a new worker. Returns false if the worker already exists.
func (p *PayrollTracker) AddWorker(workerID string, position string, compensation int) bool {
	panic("not implemented")
}

// Register: Record an entry or exit. Returns "registered", or nil if not found.
func (p *PayrollTracker) Register(workerID string, timestamp int) *string {
	panic("not implemented")
}

// GetTotal: Total time in the office, or nil if not found.
func (p *PayrollTracker) GetTotal(workerID string) *int {
	panic("not implemented")
}
