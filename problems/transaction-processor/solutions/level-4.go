package main

import (
	"fmt"
	"sort"
)

type payment struct {
	fromID      string
	toID        string
	amount      int
	scheduledAt int
	status      string
}

type change struct {
	timestamp int
	id        string
	amount    int
}

type TransactionProcessor struct {
	accounts   map[string]int // id -> balance
	spending   map[string]int // id -> total outgoing
	payments   []*payment     // in creation order; the ID is the index
	history    []change
	mergedInto map[string]string
}

func NewTransactionProcessor() *TransactionProcessor {
	return &TransactionProcessor{
		accounts:   map[string]int{},
		spending:   map[string]int{},
		mergedInto: map[string]string{},
	}
}

// The initial balance is optional
func (p *TransactionProcessor) CreateAccount(accountID string, initialBalance ...int) bool {
	if _, exists := p.accounts[accountID]; exists {
		return false
	}
	balance := 0
	if len(initialBalance) > 0 {
		balance = initialBalance[0]
	}
	p.accounts[accountID] = balance
	p.spending[accountID] = 0
	p.history = append(p.history, change{0, accountID, balance})
	return true
}

func (p *TransactionProcessor) resolve(id string) string {
	for {
		next, merged := p.mergedInto[id]
		if !merged {
			return id
		}
		id = next
	}
}

// Scheduled payments fire lazily, on the next operation with a timestamp
func (p *TransactionProcessor) processDue(timestamp []int) {
	if len(timestamp) == 0 {
		return
	}
	var due []*payment
	for _, pay := range p.payments {
		if pay.status == "pending" && pay.scheduledAt <= timestamp[0] {
			due = append(due, pay)
		}
	}
	// Stable: ties keep creation order
	sort.SliceStable(due, func(i, j int) bool { return due[i].scheduledAt < due[j].scheduledAt })
	for _, pay := range due {
		from, to := p.resolve(pay.fromID), p.resolve(pay.toID)
		if p.exists(from, to) && p.move(from, to, pay.amount, timestamp) {
			pay.status = "executed"
		} else {
			pay.status = "failed"
		}
	}
}

func (p *TransactionProcessor) exists(ids ...string) bool {
	for _, id := range ids {
		if _, ok := p.accounts[id]; !ok {
			return false
		}
	}
	return true
}

func (p *TransactionProcessor) Deposit(accountID string, amount int, timestamp ...int) *int {
	p.processDue(timestamp)
	if !p.exists(accountID) {
		return nil
	}
	p.accounts[accountID] += amount
	if len(timestamp) > 0 {
		p.history = append(p.history, change{timestamp[0], accountID, amount})
	}
	balance := p.accounts[accountID]
	return &balance
}

func (p *TransactionProcessor) Transfer(fromID, toID string, amount int, timestamp ...int) *bool {
	p.processDue(timestamp)
	if !p.exists(fromID, toID) {
		return nil
	}
	ok := p.move(fromID, toID, amount, timestamp)
	return &ok
}

func (p *TransactionProcessor) move(fromID, toID string, amount int, timestamp []int) bool {
	if p.accounts[fromID] < amount {
		return false
	}
	p.accounts[fromID] -= amount
	p.accounts[toID] += amount
	p.spending[fromID] += amount
	if len(timestamp) > 0 {
		p.history = append(p.history, change{timestamp[0], fromID, -amount}, change{timestamp[0], toID, amount})
	}
	return true
}

func (p *TransactionProcessor) GetBalance(accountID string) *int {
	if balance, ok := p.accounts[accountID]; ok {
		return &balance
	}
	return nil
}

func (p *TransactionProcessor) TopSpenders(n int) []string {
	ids := make([]string, 0, len(p.spending))
	for id := range p.spending {
		ids = append(ids, id)
	}
	sort.Slice(ids, func(i, j int) bool {
		a, b := ids[i], ids[j]
		if p.spending[a] != p.spending[b] {
			return p.spending[a] > p.spending[b]
		}
		return a < b
	})
	result := []string{}
	for _, id := range ids[:min(n, len(ids))] {
		result = append(result, fmt.Sprintf("%s(%d)", id, p.spending[id]))
	}
	return result
}

func (p *TransactionProcessor) SchedulePayment(fromID, toID string, amount, scheduledAt int) *string {
	if !p.exists(fromID, toID) {
		return nil
	}
	id := fmt.Sprintf("payment_%d", len(p.payments))
	p.payments = append(p.payments, &payment{fromID, toID, amount, scheduledAt, "pending"})
	return &id
}

func (p *TransactionProcessor) CancelPayment(paymentID string) bool {
	for i, pay := range p.payments {
		if fmt.Sprintf("payment_%d", i) == paymentID && pay.status == "pending" {
			pay.status = "cancelled"
			return true
		}
	}
	return false
}

func (p *TransactionProcessor) MergeAccounts(id1, id2 string) *bool {
	result := false
	if id1 == id2 {
		return &result
	}
	if !p.exists(id1, id2) {
		return nil
	}
	p.accounts[id1] += p.accounts[id2]
	// id2's outgoing payments are cancelled, incoming ones are redirected
	for _, pay := range p.payments {
		if pay.status != "pending" {
			continue
		}
		if pay.fromID == id2 {
			pay.status = "cancelled"
		}
		if pay.toID == id2 {
			pay.toID = id1
		}
	}
	delete(p.accounts, id2)
	delete(p.spending, id2)
	p.mergedInto[id2] = id1
	result = true
	return &result
}

func (p *TransactionProcessor) GetBalanceAt(accountID string, timeAt int) *int {
	found, balance := false, 0
	for _, entry := range p.history {
		if entry.id != accountID {
			continue
		}
		found = true
		if entry.timestamp <= timeAt {
			balance += entry.amount
		}
	}
	if !found {
		return nil
	}
	return &balance
}
