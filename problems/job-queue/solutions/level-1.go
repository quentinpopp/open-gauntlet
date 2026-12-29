package main

type job struct {
	id     string
	status string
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

func (q *JobQueue) Enqueue(jobID string, payload map[string]any) bool {
	if q.jobs[jobID] != nil {
		return false
	}
	j := &job{id: jobID, status: "pending"}
	q.jobs[jobID] = j
	q.pending = append(q.pending, j)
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
