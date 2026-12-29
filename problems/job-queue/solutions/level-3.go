package main

import (
	"cmp"
	"maps"
	"slices"
)

type job struct {
	id       string
	status   string
	priority int
	attempts int
	retryAt  int
}

type JobQueue struct {
	jobs        map[string]*job
	pending     []*job
	maxAttempts int
	baseBackoff int
}

func NewJobQueue() *JobQueue {
	return &JobQueue{
		jobs:        map[string]*job{},
		maxAttempts: 3,
		baseBackoff: 5,
	}
}

// Highest priority first; among equals, behind the ones already waiting
func (q *JobQueue) insert(j *job) {
	at := 0
	for at < len(q.pending) && q.pending[at].priority >= j.priority {
		at++
	}
	q.pending = slices.Insert(q.pending, at, j)
}

func (q *JobQueue) Enqueue(jobID string, payload map[string]any, priority ...int) bool {
	if q.jobs[jobID] != nil {
		return false
	}
	j := &job{id: jobID, status: "pending"}
	q.jobs[jobID] = j
	if len(priority) > 0 {
		j.priority = priority[0]
	}
	q.insert(j)
	return true
}

func (q *JobQueue) Dequeue() *string {
	if len(q.pending) == 0 {
		return nil
	}
	j := q.pending[0]
	q.pending = q.pending[1:]
	j.status = "running"
	return &j.id
}

func (q *JobQueue) running(jobID string) *job {
	if j := q.jobs[jobID]; j != nil && j.status == "running" {
		return j
	}
	return nil
}

func (q *JobQueue) Complete(jobID string) bool {
	j := q.running(jobID)
	if j == nil {
		return false
	}
	j.status = "completed"
	return true
}

func (q *JobQueue) Fail(jobID string) bool {
	j := q.running(jobID)
	if j == nil {
		return false
	}
	j.attempts++
	if j.attempts >= q.maxAttempts {
		j.status = "dead_letter"
	} else {
		j.status = "retrying"
		j.retryAt += q.baseBackoff * (1 << (j.attempts - 1)) // exponential backoff
	}
	return true
}

func (q *JobQueue) GetStatus(jobID string) string {
	if j := q.jobs[jobID]; j != nil {
		return j.status
	}
	return "not_found"
}

func (q *JobQueue) Peek(n int) []string {
	ids := []string{}
	for _, j := range q.pending[:min(n, len(q.pending))] {
		ids = append(ids, j.id)
	}
	return ids
}

func (q *JobQueue) QueueLength() int {
	return len(q.pending)
}

func (q *JobQueue) Configure(attempts, backoff int) {
	q.maxAttempts = attempts
	q.baseBackoff = backoff
}

// All jobs matching the condition, sorted by ID
func (q *JobQueue) find(match func(*job) bool) []*job {
	var found []*job
	for _, j := range slices.SortedFunc(maps.Values(q.jobs), func(a, b *job) int { return cmp.Compare(a.id, b.id) }) {
		if match(j) {
			found = append(found, j)
		}
	}
	return found
}

func (q *JobQueue) requeue(due []*job) []string {
	ids := []string{}
	for _, j := range due {
		j.status = "pending"
		q.insert(j)
		ids = append(ids, j.id)
	}
	return ids
}

func (q *JobQueue) ProcessRetries(timestamp int) []string {
	return q.requeue(q.find(func(j *job) bool { return j.status == "retrying" && j.retryAt <= timestamp }))
}

func (q *JobQueue) GetDeadLetter() [][]any {
	result := [][]any{}
	for _, j := range q.find(func(j *job) bool { return j.status == "dead_letter" }) {
		result = append(result, []any{j.id, j.attempts})
	}
	return result
}
