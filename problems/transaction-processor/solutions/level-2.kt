class TransactionProcessor {
    private val accounts = mutableMapOf<String, Int>() // id -> balance
    private val spending = mutableMapOf<String, Int>() // id -> total outgoing

    fun createAccount(accountId: String, initialBalance: Int = 0): Boolean {
        if (accountId in accounts) return false
        accounts[accountId] = initialBalance
        spending[accountId] = 0
        return true
    }

    fun deposit(accountId: String, amount: Int): Int? {
        val balance = accounts[accountId] ?: return null
        accounts[accountId] = balance + amount
        return balance + amount
    }

    fun transfer(fromId: String, toId: String, amount: Int): Boolean? {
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
}
