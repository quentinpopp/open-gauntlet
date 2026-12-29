package main

type TransactionProcessor struct {
	accounts map[string]int // id -> balance
}

func NewTransactionProcessor() *TransactionProcessor {
	return &TransactionProcessor{
		accounts: map[string]int{},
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
	return true
}

func (p *TransactionProcessor) exists(ids ...string) bool {
	for _, id := range ids {
		if _, ok := p.accounts[id]; !ok {
			return false
		}
	}
	return true
}

func (p *TransactionProcessor) Deposit(accountID string, amount int) *int {
	if !p.exists(accountID) {
		return nil
	}
	p.accounts[accountID] += amount
	balance := p.accounts[accountID]
	return &balance
}

func (p *TransactionProcessor) Transfer(fromID, toID string, amount int) *bool {
	var timestamp []int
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
	return true
}

func (p *TransactionProcessor) GetBalance(accountID string) *int {
	if balance, ok := p.accounts[accountID]; ok {
		return &balance
	}
	return nil
}
