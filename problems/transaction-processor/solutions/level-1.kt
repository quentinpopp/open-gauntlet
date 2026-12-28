class TransactionProcessor {
    private val accounts = mutableMapOf<String, Int>() // id -> balance

    fun createAccount(accountId: String, initialBalance: Int = 0): Boolean {
        if (accountId in accounts) return false
        accounts[accountId] = initialBalance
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
        return true
    }

    fun getBalance(accountId: String): Int? = accounts[accountId]
}
