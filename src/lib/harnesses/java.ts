import { camelCase } from '../languages';
import type { TestCase } from '@/types';

/**
 * Java test harness. Methods are called via reflection, so a solution that lacks
 * a later-level method still compiles; optional arguments are overloads.
 */

function javaString(value: string): string {
  // No \u escapes for control characters: javac decodes those before parsing
  const escapes: Record<string, string> = { '\n': '\\n', '\r': '\\r', '\t': '\\t', '\\': '\\\\', '"': '\\"' };
  return `"${value.replace(/[\\"\u0000-\u001f]/g, (c) => escapes[c] ?? `\\${c.charCodeAt(0).toString(8).padStart(3, '0')}`)}"`;
}

function javaLiteral(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'string') return javaString(value);
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) return String(value);
    return Math.abs(value) > 2147483647 ? `${value}L` : String(value);
  }
  if (Array.isArray(value)) return `__list(${value.map(javaLiteral).join(', ')})`;
  const entries = Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => [javaString(k), javaLiteral(v)]);
  return `__map(${entries.join(', ')})`;
}

export function generateJavaHarness(className: string, testCases: TestCase[]): string {
  // One method per test keeps each one well below the JVM's method size limit
  const testMethods = testCases
    .map((tc, i) => tc.code
      ? `    private static void test${i}() throws Exception {
${tc.code.java ?? 'throw new UnsupportedOperationException("This test has no Java version");'}
    }`
      : `    private static Object[][] operations${i}() {
        return new Object[][] {
${tc.operations.map((op) => `            {${op.map(javaLiteral).join(', ')}},`).join('\n')}
        };
    }`)
    .join('\n\n');

  return `import java.io.*;
import java.lang.reflect.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

class Harness {
${testMethods}

    private static List<Object> __list(Object... values) {
        return new ArrayList<>(Arrays.asList(values));
    }

    private static Map<String, Object> __map(Object... pairs) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) map.put((String) pairs[i], pairs[i + 1]);
        return map;
    }

    // Assertions for tests written as code; values are compared by their JSON form
    private static void assertEquals(Object expected, Object actual) {
        String e = json(expected), a = json(actual);
        if (!e.equals(a)) throw new AssertionError("expected " + e + ", got " + a);
    }

    private static void assertNull(Object actual) {
        assertEquals(null, actual);
    }

    private interface Block {
        void run() throws Exception;
    }

    private static void assertRaises(Block block) throws Exception {
        try {
            block.run();
        } catch (RuntimeException thrown) {
            // IllegalState-, IllegalArgument-, a plain or an own exception count.
            // Crashes such as a NullPointerException or a bad index do not
            boolean deliberate = thrown instanceof IllegalStateException
                || thrown instanceof IllegalArgumentException
                || thrown.getClass() == RuntimeException.class
                || thrown.getClass().getClassLoader() != null;
            if (deliberate) return;
            throw thrown;
        }
        throw new AssertionError("expected a RuntimeException, but nothing was thrown");
    }

    private static void assertFasterThan(long start, double limit) {
        double seconds = (System.nanoTime() - start) / 1e9;
        if (seconds >= limit) throw new AssertionError(String.format("took %.2fs, limit is %.1fs", seconds, limit));
    }

    private static Object convert(Object value, Class<?> type) {
        if (!(value instanceof Number)) return value;
        Number number = (Number) value;
        boolean integral = value instanceof Integer || value instanceof Long;
        if (type == int.class || type == Integer.class) {
            return integral && number.longValue() == number.intValue() ? (Object) number.intValue() : value;
        }
        if (type == long.class || type == Long.class) return integral ? (Object) number.longValue() : value;
        if (type == double.class || type == Double.class) return number.doubleValue();
        if (type == float.class || type == Float.class) return number.floatValue();
        return value;
    }

    private static Object[] convertAll(Object[] args, Class<?>[] types) {
        Object[] converted = new Object[args.length];
        for (int i = 0; i < args.length; i++) converted[i] = convert(args[i], types[i]);
        return converted;
    }

    private static Object call(Object instance, String name, String camel, Object[] args) throws Exception {
        for (Class<?> cls = instance.getClass(); cls != null && cls != Object.class; cls = cls.getSuperclass()) {
            for (Method method : cls.getDeclaredMethods()) {
                if ((method.getName().equals(camel) || method.getName().equals(name))
                        && method.getParameterCount() == args.length && !method.isSynthetic()) {
                    method.setAccessible(true);
                    return method.invoke(instance, convertAll(args, method.getParameterTypes()));
                }
            }
        }
        throw new NoSuchMethodException(
            "No method " + camel + " taking " + args.length + " argument(s) in " + instance.getClass().getSimpleName());
    }

    private static Object create(Object[] args) throws Exception {
        for (Constructor<?> constructor : Class.forName(${javaString(className)}).getDeclaredConstructors()) {
            if (constructor.getParameterCount() == args.length) {
                constructor.setAccessible(true);
                return constructor.newInstance(convertAll(args, constructor.getParameterTypes()));
            }
        }
        throw new NoSuchMethodException("No constructor taking " + args.length + " argument(s)");
    }

    private static String quote(String value) {
        StringBuilder out = new StringBuilder("\\"");
        for (char c : value.toCharArray()) {
            if (c == '"' || c == '\\\\') out.append('\\\\').append(c);
            else if (c < 32 || Character.isSurrogate(c)) out.append(String.format("\\\\u%04x", (int) c));
            else out.append(c);
        }
        return out.append('"').toString();
    }

    private static String json(Object value) {
        if (value == null) return "null";
        if (value instanceof Boolean) return value.toString();
        if (value instanceof Double || value instanceof Float) {
            double d = ((Number) value).doubleValue();
            if (!Double.isFinite(d)) return quote(value.toString());
            // Same text as an integer, so that code tests can compare 1.0 with 1
            return d == Math.rint(d) && Math.abs(d) < 1e15 ? Long.toString((long) d) : value.toString();
        }
        if (value instanceof Number) return value.toString();
        if (value instanceof Optional) return json(((Optional<?>) value).orElse(null));
        if (value instanceof Map) {
            // Sorted, so that equal maps have equal text
            Map<String, String> entries = new TreeMap<>();
            ((Map<?, ?>) value).forEach((k, v) -> entries.put(String.valueOf(k), json(v)));
            StringJoiner out = new StringJoiner(",", "{", "}");
            entries.forEach((k, v) -> out.add(quote(k) + ":" + v));
            return out.toString();
        }
        if (value instanceof Iterable) {
            StringJoiner out = new StringJoiner(",", "[", "]");
            for (Object item : (Iterable<?>) value) out.add(json(item));
            return out.toString();
        }
        if (value.getClass().isArray()) {
            StringJoiner out = new StringJoiner(",", "[", "]");
            for (int i = 0; i < Array.getLength(value); i++) out.add(json(Array.get(value, i)));
            return out.toString();
        }
        if (value.getClass().isRecord()) {
            StringJoiner out = new StringJoiner(",", "[", "]");
            for (RecordComponent component : value.getClass().getRecordComponents()) {
                try {
                    Method accessor = component.getAccessor();
                    accessor.setAccessible(true);
                    out.add(json(accessor.invoke(value)));
                } catch (ReflectiveOperationException e) {
                    throw new IllegalStateException(e);
                }
            }
            return out.toString();
        }
        return quote(value.toString());
    }

    private static String describe(Throwable thrown) {
        Throwable cause = thrown instanceof InvocationTargetException ? thrown.getCause() : thrown;
        String message = cause.getClass().getSimpleName()
            + (cause.getMessage() != null ? ": " + cause.getMessage() : "");
        for (StackTraceElement frame : cause.getStackTrace()) {
            if ("solution.java".equals(frame.getFileName())) return message + " (line " + frame.getLineNumber() + ")";
        }
        return message;
    }

    private static String run(Object[][] operations, Block codeTest) {
        PrintStream console = System.out;
        ByteArrayOutputStream captured = new ByteArrayOutputStream();
        // Serialize right away so later mutations can't change earlier results
        List<String> actuals = new ArrayList<>();
        String error = null;
        try {
            System.setOut(new PrintStream(captured, true, "UTF-8"));
            if (codeTest != null) codeTest.run();
            Object instance = null;
            for (Object[] operation : operations) {
                String name = (String) operation[0];
                Object[] args = Arrays.copyOfRange(operation, 1, operation.length);
                if (name.equals("init")) {
                    instance = create(args);
                    actuals.add("null");
                } else {
                    actuals.add(json(call(instance, name, __camel(name), args)));
                }
            }
        } catch (Throwable thrown) {
            error = describe(thrown);
        } finally {
            System.setOut(console);
        }
        try {
            return "{\\"actuals\\":[" + String.join(",", actuals) + "],\\"error\\":"
                + (error == null ? "null" : quote(error)) + ",\\"stdout\\":" + quote(captured.toString("UTF-8")) + "}";
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String __camel(String name) {
        switch (name) {
${[...new Set(testCases.flatMap((tc) => tc.operations.map((op) => String(op[0]))))]
  .map((name) => `            case ${javaString(name)}: return ${javaString(camelCase(name))};`)
  .join('\n')}
            default: return name;
        }
    }

    public static void main(String[] args) {
        List<java.util.function.Supplier<String>> tests = new ArrayList<>();
${testCases.map((tc, i) => tc.code
  ? `        tests.add(() -> run(new Object[0][], Harness::test${i}));`
  : `        tests.add(() -> run(operations${i}(), null));`).join('\n')}
        String first = System.getenv("GAUNTLET_FIRST_TEST");
        for (int i = first == null ? 0 : Integer.parseInt(first); i < tests.size(); i++) {
            System.out.println("\\n__HARNESS_TEST__ " + i);
            System.out.flush();
            String result = tests.get(i).get();
            System.out.println("\\n__HARNESS_RESULT__ " + i + " " + result);
            System.out.flush();
        }
    }
}
`;
}
