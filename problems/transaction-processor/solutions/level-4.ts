interface Payment {
    fromId: string;
    toId: string;
    amount: number;
    scheduledAt: number;
    status: "pending" | "executed" | "failed" | "cancelled";
}

class TransactionProcessor {
    private accounts = new Map<string, number>(); // id -> balance
    private spending = new Map<string, number>(); // id -> total outgoing
    private payments = new Map<string, Payment>(); // keeps creation order
    private history: [timestamp: number, id: string, change: number][] = [];
    private mergedInto = new Map<string, string>();

    createAccount(accountId: string, initialBalance = 0): boolean {
        if (this.accounts.has(accountId)) return false;
        this.accounts.set(accountId, initialBalance);
        this.spending.set(accountId, 0);
        this.history.push([0, accountId, initialBalance]);
        return true;
    }

    private resolve(id: string): string {
        while (this.mergedInto.has(id)) id = this.mergedInto.get(id)!;
        return id;
    }

    // Scheduled payments fire lazily, on the next operation with a timestamp
    private processDue(timestamp?: number) {
        if (timestamp === undefined) return;
        const due = [...this.payments.values()]
            .filter((p) => p.status === "pending" && p.scheduledAt <= timestamp)
            .sort((a, b) => a.scheduledAt - b.scheduledAt); // stable: ties keep creation order
        for (const p of due) {
            const [from, to] = [this.resolve(p.fromId), this.resolve(p.toId)];
            const ok = this.accounts.has(from) && this.accounts.has(to) && this.move(from, to, p.amount, timestamp);
            p.status = ok ? "executed" : "failed";
        }
    }

    deposit(accountId: string, amount: number, timestamp?: number): number | null {
        this.processDue(timestamp);
        const balance = this.accounts.get(accountId);
        if (balance === undefined) return null;
        this.accounts.set(accountId, balance + amount);
        if (timestamp !== undefined) this.history.push([timestamp, accountId, amount]);
        return balance + amount;
    }

    transfer(fromId: string, toId: string, amount: number, timestamp?: number): boolean | null {
        this.processDue(timestamp);
        if (!this.accounts.has(fromId) || !this.accounts.has(toId)) return null;
        return this.move(fromId, toId, amount, timestamp);
    }

    private move(fromId: string, toId: string, amount: number, timestamp?: number): boolean {
        if (this.accounts.get(fromId)! < amount) return false;
        this.accounts.set(fromId, this.accounts.get(fromId)! - amount);
        this.accounts.set(toId, this.accounts.get(toId)! + amount);
        this.spending.set(fromId, this.spending.get(fromId)! + amount);
        if (timestamp !== undefined) {
            this.history.push([timestamp, fromId, -amount], [timestamp, toId, amount]);
        }
        return true;
    }

    getBalance(accountId: string): number | null {
        return this.accounts.get(accountId) ?? null;
    }

    topSpenders(n: number): string[] {
        return [...this.spending]
            .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))
            .slice(0, n)
            .map(([id, total]) => `${id}(${total})`);
    }

    schedulePayment(fromId: string, toId: string, amount: number, scheduledAt: number): string | null {
        if (!this.accounts.has(fromId) || !this.accounts.has(toId)) return null;
        const id = `payment_${this.payments.size}`;
        this.payments.set(id, { fromId, toId, amount, scheduledAt, status: "pending" });
        return id;
    }

    cancelPayment(paymentId: string): boolean {
        const payment = this.payments.get(paymentId);
        if (payment?.status !== "pending") return false;
        payment.status = "cancelled";
        return true;
    }

    mergeAccounts(id1: string, id2: string): boolean | null {
        if (id1 === id2) return false;
        if (!this.accounts.has(id1) || !this.accounts.has(id2)) return null;
        this.accounts.set(id1, this.accounts.get(id1)! + this.accounts.get(id2)!);
        // id2's outgoing payments are cancelled, incoming ones are redirected
        for (const p of this.payments.values()) {
            if (p.status !== "pending") continue;
            if (p.fromId === id2) p.status = "cancelled";
            if (p.toId === id2) p.toId = id1;
        }
        this.accounts.delete(id2);
        this.spending.delete(id2);
        this.mergedInto.set(id2, id1);
        return true;
    }

    getBalanceAt(accountId: string, timeAt: number): number | null {
        const entries = this.history.filter(([, id]) => id === accountId);
        if (entries.length === 0) return null;
        return entries.filter(([time]) => time <= timeAt).reduce((sum, [, , change]) => sum + change, 0);
    }
}
