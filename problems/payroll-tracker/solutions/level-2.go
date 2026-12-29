package main

import (
	"cmp"
	"fmt"
	"maps"
	"slices"
)

type worker struct {
	entryTime *int
	totalTime int
}

type PayrollTracker struct {
	workers map[string]*worker
}

func NewPayrollTracker() *PayrollTracker {
	return &PayrollTracker{workers: map[string]*worker{}}
}

func (p *PayrollTracker) AddWorker(workerID, position string, compensation int) bool {
	if p.workers[workerID] != nil {
		return false
	}
	p.workers[workerID] = &worker{}
	return true
}

func (p *PayrollTracker) Register(workerID string, timestamp int) *string {
	w := p.workers[workerID]
	if w == nil {
		return nil
	}
	if w.entryTime == nil {
		w.entryTime = &timestamp
	} else {
		w.totalTime += timestamp - *w.entryTime
		w.entryTime = nil
	}
	result := "registered"
	return &result
}

func (p *PayrollTracker) GetTotal(workerID string) *int {
	if w := p.workers[workerID]; w != nil {
		return &w.totalTime
	}
	return nil
}

func (p *PayrollTracker) TopWorkers(n int) []string {
	ids := slices.SortedFunc(maps.Keys(p.workers), func(a, b string) int {
		return cmp.Or(cmp.Compare(p.workers[b].totalTime, p.workers[a].totalTime), cmp.Compare(a, b))
	})
	result := []string{}
	for _, id := range ids[:min(n, len(ids))] {
		result = append(result, fmt.Sprintf("%s(%d)", id, p.workers[id].totalTime))
	}
	return result
}
