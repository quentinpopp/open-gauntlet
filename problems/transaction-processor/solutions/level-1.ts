class TransactionProcessor {
    private accounts = new Map<string, number>(); // id -> balance

    createAccount(accountId: string, initialBalance = 0): boolean {
        if (this.accounts.has(accountId)) return false;
        this.accounts.set(accountId, initialBalance);
        return true;
    }

    deposit(accountId: string, amount: number): number | null {
        const balance = this.accounts.get(accountId);
        if (balance === undefined) return null;
        this.accounts.set(accountId, balance + amount);
        return balance + amount;
    }

    transfer(fromId: string, toId: string, amount: number): boolean | null {
        if (!this.accounts.has(fromId) || !this.accounts.has(toId)) return null;
        return this.move(fromId, toId, amount);
    }

    private move(fromId: string, toId: string, amount: number, timestamp?: number): boolean {
        if (this.accounts.get(fromId)! < amount) return false;
        this.accounts.set(fromId, this.accounts.get(fromId)! - amount);
        this.accounts.set(toId, this.accounts.get(toId)! + amount);
        return true;
    }

    getBalance(accountId: string): number | null {
        return this.accounts.get(accountId) ?? null;
    }
}
