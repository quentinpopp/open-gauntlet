class Payment(val fromId: String, var toId: String, val amount: Int, val scheduledAt: Int) {
    var status = "pending"
}

class TransactionProcessor {
    private val accounts = mutableMapOf<String, Int>() // id -> balance
    private val spending = mutableMapOf<String, Int>() // id -> total outgoing
    private val payments = linkedMapOf<String, Payment>() // keeps creation order
    private val history = mutableListOf<Triple<Int, String, Int>>() // (timestamp, id, change)
    private val mergedInto = mutableMapOf<String, String>()

    fun createAccount(accountId: String, initialBalance: Int = 0): Boolean {
        if (accountId in accounts) return false
        accounts[accountId] = initialBalance
        spending[accountId] = 0
        history.add(Triple(0, accountId, initialBalance))
        return true
    }

    private fun resolve(id: String): String = mergedInto[id]?.let { resolve(it) } ?: id

    // Scheduled payments fire lazily, on the next operation with a timestamp
    private fun processDue(timestamp: Int?) {
        if (timestamp == null) return
        val due = payments.values
            .filter { it.status == "pending" && it.scheduledAt <= timestamp }
            .sortedBy { it.scheduledAt } // stable: ties keep creation order
        for (p in due) {
            val from = resolve(p.fromId)
            val to = resolve(p.toId)
            val ok = from in accounts && to in accounts && move(from, to, p.amount, timestamp)
            p.status = if (ok) "executed" else "failed"
        }
    }

    fun deposit(accountId: String, amount: Int, timestamp: Int? = null): Int? {
        processDue(timestamp)
        val balance = accounts[accountId] ?: return null
        accounts[accountId] = balance + amount
        if (timestamp != null) history.add(Triple(timestamp, accountId, amount))
        return balance + amount
    }

    fun transfer(fromId: String, toId: String, amount: Int, timestamp: Int? = null): Boolean? {
        processDue(timestamp)
        if (fromId !in accounts || toId !in accounts) return null
        return move(fromId, toId, amount, timestamp)
    }

    private fun move(fromId: String, toId: String, amount: Int, timestamp: Int?): Boolean {
        if (accounts.getValue(fromId) < amount) return false
        accounts[fromId] = accounts.getValue(fromId) - amount
        accounts[toId] = accounts.getValue(toId) + amount
        spending[fromId] = spending.getValue(fromId) + amount
        if (timestamp != null) {
            history.add(Triple(timestamp, fromId, -amount))
            history.add(Triple(timestamp, toId, amount))
        }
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

    fun mergeAccounts(id1: String, id2: String): Boolean? {
        if (id1 == id2) return false
        if (id1 !in accounts || id2 !in accounts) return null
        accounts[id1] = accounts.getValue(id1) + accounts.getValue(id2)
        // id2's outgoing payments are cancelled, incoming ones are redirected
        for (p in payments.values.filter { it.status == "pending" }) {
            if (p.fromId == id2) p.status = "cancelled"
            if (p.toId == id2) p.toId = id1
        }
        accounts.remove(id2)
        spending.remove(id2)
        mergedInto[id2] = id1
        return true
    }

    fun getBalanceAt(accountId: String, timeAt: Int): Int? {
        val entries = history.filter { it.second == accountId }
        if (entries.isEmpty()) return null
        return entries.filter { it.first <= timeAt }.sumOf { it.third }
    }
}
