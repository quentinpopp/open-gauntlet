package main

import "slices"

type job struct {
	id       string
	status   string
	priority int
}

type JobQueue struct {
	jobs    map[string]*job
	pending []*job
}

func NewJobQueue() *JobQueue {
	return &JobQueue{
		jobs: map[string]*job{},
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
	j.status = "failed"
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

func (q *JobQueue) GetFailedJobs() []string {
	ids := []string{}
	for id, j := range q.jobs {
		if j.status == "failed" {
			ids = append(ids, id)
		}
	}
	slices.Sort(ids)
	return ids
}
