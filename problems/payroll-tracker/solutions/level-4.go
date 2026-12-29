package main

import (
	"cmp"
	"fmt"
	"maps"
	"slices"
)

type rate struct {
	validFrom, rate int
}

type worker struct {
	entryTime *int
	totalTime int
	shifts    [][2]int // (start, end)
	rates     []rate
}

type PayrollTracker struct {
	workers    map[string]*worker
	doublePaid [][2]int // sorted, non-overlapping
}

func NewPayrollTracker() *PayrollTracker {
	return &PayrollTracker{workers: map[string]*worker{}}
}

func (p *PayrollTracker) AddWorker(workerID, position string, compensation int) bool {
	if p.workers[workerID] != nil {
		return false
	}
	p.workers[workerID] = &worker{}
	p.workers[workerID].rates = []rate{{0, compensation}}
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
		w.shifts = append(w.shifts, [2]int{*w.entryTime, timestamp})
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

func (p *PayrollTracker) Promote(workerID string, timestamp int, newPosition string, newCompensation int) *bool {
	w := p.workers[workerID]
	if w == nil {
		return nil
	}
	// Mid-shift: close the shift at the old rate and reopen it
	if w.entryTime != nil {
		w.shifts = append(w.shifts, [2]int{*w.entryTime, timestamp})
		w.totalTime += timestamp - *w.entryTime
		w.entryTime = &timestamp
	}
	w.rates = append(w.rates, rate{timestamp, newCompensation})
	result := true
	return &result
}

func (p *PayrollTracker) GetSalary(workerID string, start, end int) *int {
	w := p.workers[workerID]
	if w == nil {
		return nil
	}
	salary := 0
	for _, shift := range w.shifts {
		// Split each shift at the rate changes
		for i, change := range w.rates {
			from := max(shift[0], start, change.validFrom)
			to := min(shift[1], end)
			if i+1 < len(w.rates) {
				to = min(to, w.rates[i+1].validFrom)
			}
			if from >= to {
				continue
			}
			extra := 0
			for _, period := range p.doublePaid {
				extra += max(0, min(to, period[1])-max(from, period[0]))
			}
			salary += (to - from + extra) * change.rate
		}
	}
	return &salary
}

func (p *PayrollTracker) SetDoublePaid(start, end int) {
	all := append(slices.Clone(p.doublePaid), [2]int{start, end})
	slices.SortFunc(all, func(a, b [2]int) int { return cmp.Compare(a[0], b[0]) })
	merged := [][2]int{}
	for _, period := range all {
		if last := len(merged) - 1; last >= 0 && period[0] <= merged[last][1] {
			merged[last][1] = max(merged[last][1], period[1])
		} else {
			merged = append(merged, period)
		}
	}
	p.doublePaid = merged
}
