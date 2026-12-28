class Payment(val fromId: String, var toId: String, val amount: Int, val scheduledAt: Int) {
    var status = "pending"
}

class TransactionProcessor {
    private val accounts = mutableMapOf<String, Int>() // id -> balance
    private val spending = mutableMapOf<String, Int>() // id -> total outgoing
    private val payments = linkedMapOf<String, Payment>() // keeps creation order

    fun createAccount(accountId: String, initialBalance: Int = 0): Boolean {
        if (accountId in accounts) return false
        accounts[accountId] = initialBalance
        spending[accountId] = 0
        return true
    }

    // Scheduled payments fire lazily, on the next operation with a timestamp
    private fun processDue(timestamp: Int?) {
        if (timestamp == null) return
        val due = payments.values
            .filter { it.status == "pending" && it.scheduledAt <= timestamp }
            .sortedBy { it.scheduledAt } // stable: ties keep creation order
        for (p in due) {
            val ok = p.fromId in accounts && p.toId in accounts && move(p.fromId, p.toId, p.amount)
            p.status = if (ok) "executed" else "failed"
        }
    }

    fun deposit(accountId: String, amount: Int, timestamp: Int? = null): Int? {
        processDue(timestamp)
        val balance = accounts[accountId] ?: return null
        accounts[accountId] = balance + amount
        return balance + amount
    }

    fun transfer(fromId: String, toId: String, amount: Int, timestamp: Int? = null): Boolean? {
        processDue(timestamp)
        if (fromId !in accounts || toId !in accounts) return null
        return move(fromId, toId, amount)
    }

    private fun move(fromId: String, toId: String, amount: Int): Boolean {
        if (accounts.getValue(fromId) < amount) return false
        accounts[fromId] = accounts.getValue(fromId) - amount
        accounts[toId] = accounts.getValue(toId) + amount
        spending[fromId] = spending.getValue(fromId) + amount
        return true
    }

    fun getBalance(accountId: String): Int? = accounts[accountId]

    fun topSpenders(n: Int): List<String> =
        spending.entries
            .sortedWith(compareByDescending<Map.Entry<String, Int>> { it.value }.thenBy { it.key })
            .take(n)
            .map { "${it.key}(${it.value})" }

    fun schedulePayment(fromId: String, toId: String, amount: Int, scheduledAt: Int): String? {
        if (fromId !in accounts || toId !in accounts) return null
        val id = "payment_${payments.size}"
        payments[id] = Payment(fromId, toId, amount, scheduledAt)
        return id
    }

    fun cancelPayment(paymentId: String): Boolean {
        val payment = payments[paymentId]?.takeIf { it.status == "pending" } ?: return false
        payment.status = "cancelled"
        return true
    }
}
