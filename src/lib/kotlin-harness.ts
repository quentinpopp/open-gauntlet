import type { TestCase } from '@/types';

/**
 * Kotlin test harness.
 *
 * Unlike the Python harness, the generated program does not compare anything:
 * it replays the operations and prints what came back, and the comparison
 * happens here in TypeScript. Test data is emitted as Kotlin literals, so no
 * JSON parser is needed on the Kotlin side.
 *
 * Methods are called via reflection. A solution that lacks a later-level method
 * still compiles, and both `add_file` and `addFile` are accepted.
 */

function kotlinString(value: string): string {
  const escaped = value.replace(/[\\"$\u0000-\u001f]/g, (c) =>
    c === '\\' || c === '"' || c === '$' ? `\\${c}` : `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`
  );
  return `"${escaped}"`;
}

function kotlinLiteral(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'string') return kotlinString(value);
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) return String(value);
    return Math.abs(value) > 2147483647 ? `${value}L` : String(value);
  }
  if (Array.isArray(value)) return `listOf<Any?>(${value.map(kotlinLiteral).join(', ')})`;
  const entries = Object.entries(value as Record<string, unknown>).map(
    ([k, v]) => `${kotlinString(k)} to ${kotlinLiteral(v)}`
  );
  return `linkedMapOf<String, Any?>(${entries.join(', ')})`;
}

export function generateKotlinHarness(className: string, testCases: TestCase[]): string {
  // One function per test keeps each one well below the JVM's method size limit
  const testFunctions = testCases
    .map((tc, i) => tc.code
      ? `private fun test${i}() {
${tc.code.kotlin ?? 'error("This test has no Kotlin version")'}
}`
      : `private fun operations${i}(): List<List<Any?>> = listOf(
${tc.operations.map((op) => `    listOf<Any?>(${op.map(kotlinLiteral).join(', ')})`).join(',\n')}
)`)
    .join('\n\n');

  return `import java.io.ByteArrayOutputStream
import java.io.PrintStream
import java.lang.reflect.InvocationTargetException
import java.lang.reflect.Method

${testFunctions}

// Assertions for tests written as code
private fun assertEquals(expected: Any?, actual: Any?) {
    if (expected != actual) throw AssertionError("expected $expected, got $actual")
}

private fun assertNull(actual: Any?) = assertEquals(null, actual)

private fun assertRaises(block: () -> Any?) {
    try {
        block()
    } catch (thrown: RuntimeException) {
        // error(), require(), check(), a plain or an own exception count. Crashes such as
        // a NullPointerException or a bad index do not
        val deliberate = thrown is IllegalStateException || thrown is IllegalArgumentException ||
            thrown.javaClass == RuntimeException::class.java || thrown.javaClass.classLoader != null
        if (deliberate) return
        throw thrown
    }
    throw AssertionError("expected a RuntimeException, but nothing was thrown")
}

private fun secondsSince(start: Long): Double = (System.nanoTime() - start) / 1e9

private fun assertFasterThan(start: Long, limit: Double) {
    val seconds = secondsSince(start)
    if (seconds >= limit) throw AssertionError("took %.2fs, limit is %.1fs".format(seconds, limit))
}

private fun runCode(test: () -> Unit): String {
    val console = System.out
    val captured = ByteArrayOutputStream()
    System.setOut(PrintStream(captured, true, "UTF-8"))
    var error: String? = null
    try {
        test()
    } catch (thrown: Throwable) {
        error = describe(thrown)
    } finally {
        System.setOut(console)
    }
    return "{\\"actuals\\":[],\\"error\\":" + (error?.let(::quote) ?: "null") +
        ",\\"stdout\\":" + quote(captured.toString("UTF-8")) + "}"
}

private fun convert(value: Any?, type: Class<*>): Any? {
    if (value !is Number) return value
    val integral = value is Int || value is Long
    return when (type) {
        Int::class.javaPrimitiveType, Int::class.javaObjectType ->
            if (integral && value.toLong() == value.toInt().toLong()) value.toInt() else value
        Long::class.javaPrimitiveType, Long::class.javaObjectType -> if (integral) value.toLong() else value
        Double::class.javaPrimitiveType, Double::class.javaObjectType -> value.toDouble()
        Float::class.javaPrimitiveType, Float::class.javaObjectType -> value.toFloat()
        else -> value
    }
}

private fun zeroOf(type: Class<*>): Any? = when (type) {
    Int::class.javaPrimitiveType -> 0
    Long::class.javaPrimitiveType -> 0L
    Double::class.javaPrimitiveType -> 0.0
    Float::class.javaPrimitiveType -> 0.0f
    Boolean::class.javaPrimitiveType -> false
    Short::class.javaPrimitiveType -> 0.toShort()
    Byte::class.javaPrimitiveType -> 0.toByte()
    Char::class.javaPrimitiveType -> ' '
    else -> null
}

private fun camelCase(name: String): String =
    name.split("_").mapIndexed { i, part -> if (i == 0) part else part.replaceFirstChar { it.uppercase() } }
        .joinToString("")

private fun call(instance: Any, name: String, args: List<Any?>): Any? {
    val cls = instance.javaClass
    val names = listOf(name, camelCase(name)).distinct()
    val methods: List<Method> = cls.methods.filter { it.name in names && !it.isSynthetic }

    val exact = methods.firstOrNull { it.parameterCount == args.size }
    if (exact != null) {
        exact.isAccessible = true
        return finish(exact, exact.invoke(instance, *Array(args.size) { convert(args[it], exact.parameterTypes[it]) }))
    }

    // Fewer arguments than parameters: fill in Kotlin default values
    for (method in methods.filter { it.parameterCount > args.size && it.parameterCount <= 32 }) {
        val bridge = cls.declaredMethods.firstOrNull {
            it.name == method.name + "\\$default" && it.parameterCount == method.parameterCount + 3
        } ?: continue
        var mask = 0
        val values = Array(method.parameterCount) { i ->
            if (i < args.size) convert(args[i], method.parameterTypes[i])
            else { mask = mask or (1 shl i); zeroOf(method.parameterTypes[i]) }
        }
        bridge.isAccessible = true
        return finish(method, bridge.invoke(null, instance, *values, mask, null))
    }

    throw NoSuchMethodException(
        "No method \${names.joinToString(" or ")} taking \${args.size} argument(s) in \${cls.simpleName}"
    )
}

private fun finish(method: Method, result: Any?): Any? =
    if (method.returnType == Void.TYPE) null else result

private fun create(args: List<Any?>): Any {
    val cls = Class.forName(${kotlinString(className)})
    val constructor = cls.constructors.firstOrNull { it.parameterCount == args.size }
        ?: throw NoSuchMethodException("No constructor taking \${args.size} argument(s) in \${cls.simpleName}")
    return constructor.newInstance(*Array(args.size) { convert(args[it], constructor.parameterTypes[it]) })
}

private fun quote(value: String): String = buildString {
    append('"')
    for (c in value) {
        when {
            c == '"' || c == '\\\\' -> append('\\\\').append(c)
            c.code < 32 || c.isSurrogate() -> append("\\\\u").append(c.code.toString(16).padStart(4, '0'))
            else -> append(c)
        }
    }
    append('"')
}

private fun json(value: Any?): String = when (value) {
    null, Unit -> "null"
    is Boolean -> value.toString()
    is Double -> if (value.isFinite()) value.toString() else quote(value.toString())
    is Float -> if (value.isFinite()) value.toString() else quote(value.toString())
    is Number -> value.toString()
    is Map<*, *> -> value.entries.joinToString(",", "{", "}") { quote(it.key.toString()) + ":" + json(it.value) }
    is Iterable<*> -> value.joinToString(",", "[", "]") { json(it) }
    is Sequence<*> -> json(value.toList())
    is Array<*> -> json(value.toList())
    is IntArray -> json(value.toList())
    is LongArray -> json(value.toList())
    is DoubleArray -> json(value.toList())
    is BooleanArray -> json(value.toList())
    is Pair<*, *> -> json(listOf(value.first, value.second))
    is Triple<*, *, *> -> json(listOf(value.first, value.second, value.third))
    else -> quote(value.toString())
}

private fun describe(thrown: Throwable): String {
    val cause = if (thrown is InvocationTargetException) thrown.targetException else thrown
    val line = cause.stackTrace.firstOrNull { it.fileName == "solution.kt" }?.lineNumber
    val message = cause.javaClass.simpleName + (cause.message?.let { ": " + it } ?: "")
    return if (line != null) "$message (line $line)" else message
}

private fun runTest(operations: List<List<Any?>>): String {
    val console = System.out
    val captured = ByteArrayOutputStream()
    System.setOut(PrintStream(captured, true, "UTF-8"))

    // Serialize right away so later mutations can't change earlier results
    val actuals = mutableListOf<String>()
    var instance: Any? = null
    var error: String? = null
    try {
        for (operation in operations) {
            val name = operation[0] as String
            val args = operation.drop(1)
            if (name == "init") {
                instance = create(args)
                actuals.add("null")
            } else {
                actuals.add(json(call(instance!!, name, args)))
            }
        }
    } catch (thrown: Throwable) {
        error = describe(thrown)
    } finally {
        System.setOut(console)
    }

    return "{\\"actuals\\":" + actuals.joinToString(",", "[", "]") +
        ",\\"error\\":" + (error?.let(::quote) ?: "null") +
        ",\\"stdout\\":" + quote(captured.toString("UTF-8")) + "}"
}

fun main() {
    val results = listOf<() -> String>(
${testCases.map((tc, i) => tc.code ? `        { runCode(::test${i}) }` : `        { runTest(operations${i}()) }`).join(',\n')}
    ).map { it() }
    println("__HARNESS_RESULT__")
    println(results.joinToString(",", "[", "]"))
}
`;
}

function jsonEquals(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const aKeys = Object.keys(a);
  if (aKeys.length !== Object.keys(b).length) return false;
  return aKeys.every(
    (k) => k in b && jsonEquals((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])
  );
}

export interface KotlinRawResult {
  actuals: unknown[];
  error: string | null;
  stdout: string;
}

/** Turn the raw harness output into the same result shape the Python harness prints. */
export function evaluateKotlinResults(raw: KotlinRawResult[], testCases: TestCase[]) {
  return raw.map((r, index) => {
    const tc = testCases[index];
    if (tc.code) {
      const passed = r.error === null;
      return {
        name: tc.name,
        passed,
        expected: 'passes',
        actual: r.error ?? 'passes',
        index,
        stdout: r.stdout,
        ...(passed ? {} : { mismatch_expected: JSON.stringify('passes'), mismatch_actual: JSON.stringify(r.error) }),
      };
    }
    const expected: unknown[] = tc.expected;
    let mismatch = expected.findIndex((e, j) => j >= r.actuals.length || !jsonEquals(e, r.actuals[j]));
    if (r.error !== null) mismatch = r.actuals.length;
    const passed = mismatch === -1;

    return {
      name: tc.name,
      passed,
      expected: JSON.stringify(expected),
      actual: JSON.stringify(r.actuals),
      index,
      stdout: r.stdout,
      ...(passed
        ? {}
        : {
            mismatch_index: mismatch,
            mismatch_expected: JSON.stringify(expected[mismatch] ?? null),
            mismatch_actual: JSON.stringify(r.error !== null ? `Error: ${r.error}` : r.actuals[mismatch] ?? null),
            mismatch_operation: tc.operations[mismatch],
          }),
    };
  });
}
