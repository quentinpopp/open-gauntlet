import type { TestCase } from '@/types';
import { methodName } from './languages';
import { parameterTypes, rustArguments } from './harnesses/rust';

/** Tests written out as source code: for the test list and for the custom tab. */

type Operation = (string | number | boolean | null)[];

const NAMED_LIKE_PYTHON = new Set(['python', 'rust']);

function variableName(className: string, language: string): string {
  const camel = className.charAt(0).toLowerCase() + className.slice(1);
  return NAMED_LIKE_PYTHON.has(language) ? camel.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase()) : camel;
}

/** A new variable holding this value. */
function declare(name: string, value: string, language: string, mutable = false): string {
  if (language === 'python') return `${name} = ${value}`;
  if (language === 'kotlin') return `val ${name} = ${value}`;
  if (language === 'java') return `var ${name} = ${value};`;
  if (language === 'typescript') return `const ${name} = ${value};`;
  if (language === 'go') return `${name} := ${value}`;
  return `let ${mutable ? 'mut ' : ''}${name} = ${value};`;
}

/** The calls of an operations test, as shown in the test list. */
function reconstructOperations(operations: Operation[], className: string, language: string, solution: string): string {
  return operations
    .map((op, i) => {
      if (op[0] === 'init') return declare(variableName(className, language), constructorCall(className, language), language, true);
      const call = formatOperation(op, className, language, solution);
      if (i === operations.length - 1) return declare('result', call, language);
      return ['java', 'typescript', 'rust'].includes(language) ? call + ';' : call;
    })
    .join('\n');
}

function constructorCall(className: string, language: string): string {
  if (language === 'java' || language === 'typescript') return `new ${className}()`;
  if (language === 'go') return `New${className}()`;
  if (language === 'rust') return `${className}::new()`;
  return `${className}()`;
}

function stringifyArg(val: unknown, language: string): string {
  if (val === null) return { python: 'None', go: 'nil', rust: 'None' }[language] ?? 'null';
  if (typeof val === 'string') return language === 'kotlin' ? JSON.stringify(val).replaceAll('$', '\\$') : JSON.stringify(val);
  if (typeof val === 'boolean') return language === 'python' ? (val ? 'True' : 'False') : String(val);
  if (Array.isArray(val)) {
    const items = val.map((v) => stringifyArg(v, language)).join(', ');
    if (language === 'kotlin') return `listOf(${items})`;
    if (language === 'java') return `List.of(${items})`;
    if (language === 'go') return `[]string{${items}}`;
    if (language === 'rust') return `vec![${val.map((v) => `${stringifyArg(v, language)}.into()`).join(', ')}]`;
    return `[${items}]`;
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>);
    const pairs = (format: (k: string, v: string) => string) =>
      entries.map(([k, v]) => format(`"${k}"`, stringifyArg(v, language))).join(', ');
    if (language === 'kotlin') return `mapOf(${pairs((k, v) => `${k} to ${v}`)})`;
    if (language === 'java') return `Map.of(${pairs((k, v) => `${k}, ${v}`)})`;
    if (language === 'go') return `map[string]any{${pairs((k, v) => `${k}: ${v}`)}}`;
    if (language === 'rust') {
      const values = entries.map(([k, v]) => {
        const variant = typeof v === 'string' ? `Value::Str(${stringifyArg(v, language)}.into())`
          : typeof v === 'boolean' ? `Value::Bool(${v})`
          : typeof v === 'number' ? `Value::Int(${v})`
          : 'Value::Null';
        return `("${k}".into(), ${variant})`;
      });
      return `HashMap::from([${values.join(', ')}])`;
    }
    return `{${pairs((k, v) => `${k}: ${v}`)}}`;
  }
  return String(val);
}

/** The solution is only read for Rust, whose arguments depend on the declared types. */
export function formatOperation(op: Operation, className: string, language: string, solution: string): string {
  const method = op[0] as string;
  if (method === 'init') return constructorCall(className, language);
  const types = language === 'rust' ? parameterTypes(solution, className, method) : null;
  const args = (types ? rustArguments(op.slice(1), types) : op.slice(1).map((a) => stringifyArg(a, language))).join(', ');
  return `${variableName(className, language)}.${methodName(method, language)}(${args})`;
}

/** A starting point for the "custom" tab. */
export function customTemplateFor(className: string, language: string): string {
  const comment = '// Write your test code here';
  switch (language) {
    case 'kotlin':
      return `fun main() {\n    ${comment}\n    val store = ${className}()\n    println(store)\n}\n`;
    case 'java':
      return `class CustomTest {\n    public static void main(String[] args) {\n        ${comment}\n        var store = new ${className}();\n        System.out.println(store);\n    }\n}\n`;
    case 'typescript':
      return `${comment}\nconst store = new ${className}();\nconsole.log(store);\n`;
    case 'go':
      return `package main\n\nimport "fmt"\n\nfunc main() {\n\t${comment}\n\tstore := New${className}()\n\tfmt.Printf("%+v\\n", store)\n}\n`;
    case 'rust':
      return `include!("prelude.rs");\ninclude!("solution.rs");\n\nfn main() {\n    ${comment}\n    let mut store = ${className}::new();\n    println!("ready");\n}\n`;
    default:
      return `from solution import ${className}\n\n# Write your test code here\nstore = ${className}()\nprint(store)\n`;
  }
}

/** The body of a test, as shown in the test list. */
export function formatTest(test: TestCase, className: string, language: string, solution: string): string {
  return test.code?.[language] ?? reconstructOperations(test.operations, className, language, solution);
}

/** Whether the solution declares this method without a result, so that the call can't be printed. */
function returnsNothing(method: string, language: string, solution: string): boolean {
  const name = methodName(method, language);
  const declaration = {
    kotlin: `\\bfun\\s+${name}\\s*\\([^)]*\\)\\s*\\{`,
    java: `\\bvoid\\s+${name}\\s*\\(`,
    typescript: `\\b${name}\\s*\\([^)]*\\)\\s*:\\s*void\\b`,
    go: `\\)\\s*${name}\\s*\\([^)]*\\)\\s*\\{`,
    rust: `\\bfn\\s+${name}\\s*\\([^)]*\\)\\s*\\{`,
  }[language];
  return declaration !== undefined && new RegExp(declaration).test(solution);
}

const PRINT: Record<string, (call: string) => string> = {
  python: (call) => `print(${call})`,
  kotlin: (call) => `println(${call})`,
  java: (call) => `System.out.println(${call});`,
  typescript: (call) => `console.log(${call});`,
  // Println would show the address of a *int or *string
  go: (call) => `show(${call})`,
  rust: (call) => `println!("{:?}", ${call});`,
};

/** Every call of the test, printing its result next to the expected one. */
function printedOperations(test: TestCase, className: string, language: string, solution: string): string {
  const comment = language === 'python' ? ' #' : '//';
  const end = ['java', 'typescript', 'rust'].includes(language) ? ';' : '';
  return test.operations
    .map((op, i) => {
      const call = formatOperation(op, className, language, solution);
      if (op[0] === 'init') return declare(variableName(className, language), call, language, true);
      if (returnsNothing(op[0] as string, language, solution)) return call + end;
      return `${PRINT[language](call)} ${comment} expected: ${JSON.stringify(test.expected[i] ?? null)}`;
    })
    .join('\n');
}

/**
 * The assertions that tests written as code use. Shorter than the ones in the
 * harnesses: a failure ends the program with its message and stack trace.
 */
const HELPERS: Record<string, Record<string, string>> = {
  kotlin: {
    assertEquals: `private fun assertEquals(expected: Any?, actual: Any?) =
    check(expected == actual) { "expected $expected, got $actual" }`,
    assertNull: `private fun assertNull(actual: Any?) = check(actual == null) { "expected null, got $actual" }`,
    assertRaises: `private fun assertRaises(block: () -> Any?) =
    check(runCatching(block).exceptionOrNull() is RuntimeException) { "expected a RuntimeException" }`,
    assertFasterThan: `private fun assertFasterThan(start: Long, limit: Double) {
    val seconds = (System.nanoTime() - start) / 1e9
    check(seconds < limit) { "took $seconds s, limit is $limit s" }
}`,
  },
  java: {
    assertEquals: `    static void assertEquals(Object expected, Object actual) {
        // Compared as text, so that 1 and 1L are equal
        if (!Objects.equals(expected, actual) && !String.valueOf(expected).equals(String.valueOf(actual)))
            throw new AssertionError("expected " + expected + ", got " + actual);
    }`,
    assertNull: `    static void assertNull(Object actual) {
        if (actual != null) throw new AssertionError("expected null, got " + actual);
    }`,
    assertRaises: `    static void assertRaises(Runnable block) {
        try {
            block.run();
        } catch (RuntimeException thrown) {
            return;
        }
        throw new AssertionError("expected a RuntimeException");
    }`,
    assertFasterThan: `    static void assertFasterThan(long start, double limit) {
        double seconds = (System.nanoTime() - start) / 1e9;
        if (seconds >= limit) throw new AssertionError("took " + seconds + "s, limit is " + limit + "s");
    }`,
  },
  typescript: {
    assertEquals: `function assertEquals(expected: unknown, actual: unknown) {
  const [e, a] = [JSON.stringify(expected), JSON.stringify(actual)];
  if (e !== a) throw new Error(\`expected \${e}, got \${a}\`);
}`,
    assertNull: `function assertNull(actual: unknown) {
  if (actual != null) throw new Error(\`expected null, got \${JSON.stringify(actual)}\`);
}`,
    assertRaises: `function assertRaises(block: () => unknown) {
  try {
    block();
  } catch {
    return;
  }
  throw new Error('expected an Error');
}`,
    assertFasterThan: `function assertFasterThan(start: number, limit: number) {
  const seconds = (performance.now() - start) / 1000;
  if (seconds >= limit) throw new Error(\`took \${seconds}s, limit is \${limit}s\`);
}`,
  },
  go: {
    show: `func show(value any) {
	text, _ := json.Marshal(value)
	fmt.Println(string(text))
}`,
    assertEquals: `func assertEquals(expected any, actual any) {
	e, _ := json.Marshal(expected)
	a, _ := json.Marshal(actual)
	// A nil slice or map is as good as an empty one
	if string(e) != string(a) && !(string(a) == "null" && (string(e) == "[]" || string(e) == "{}")) {
		panic(fmt.Sprintf("expected %s, got %s", e, a))
	}
}`,
    assertNull: `func assertNull(actual any) {
	if a, _ := json.Marshal(actual); string(a) != "null" {
		panic(fmt.Sprintf("expected nil, got %s", a))
	}
}`,
    assertRaises: `func assertRaises(block func()) {
	defer func() {
		if recover() == nil {
			panic("expected a panic")
		}
	}()
	block()
}`,
    assertFasterThan: `func assertFasterThan(start time.Time, limit float64) {
	if seconds := time.Since(start).Seconds(); seconds >= limit {
		panic(fmt.Sprintf("took %.2fs, limit is %.1fs", seconds, limit))
	}
}`,
  },
};

const GO_IMPORTS: Record<string, string> = {
  json: 'encoding/json',
  fmt: 'fmt',
  sync: 'sync',
  atomic: 'sync/atomic',
  time: 'time',
};

const indent = (code: string, by: string) => code.replace(/^(?=.)/gm, by);

/** A runnable program for the custom tab that does what this test does. */
export function customTestFor(test: TestCase, className: string, language: string, solution: string): string {
  const title = `${language === 'python' ? '#' : '//'} ${test.name}\n`;
  const code = test.code?.[language];
  const passed = PRINT[language]('"passed"').replace(/^show/, 'fmt.Println').replace('{:?}', '{}');
  const body = code !== undefined
    ? `${code}\n${passed}`
    : printedOperations(test, className, language, solution);
  const helpers = Object.entries(HELPERS[language] ?? {})
    // assertRaises { .. } in Kotlin has no parenthesis
    .filter(([name]) => new RegExp(`\\b${name}\\s*[({]`).test(body))
    .map(([, source]) => source);
  const after = helpers.map((helper) => `\n${helper}\n`).join('');

  switch (language) {
    case 'kotlin':
      return `${title}fun main() {\n${indent(body, '    ')}\n}\n${after}`;
    case 'java':
      return `import java.util.*;\nimport java.util.concurrent.*;\nimport java.util.concurrent.atomic.*;\n\n${title}class CustomTest {\n    public static void main(String[] args) throws Exception {\n${indent(body, '        ')}\n    }\n${after}}\n`;
    case 'typescript':
      return `${title}${body}\n${after}`;
    case 'go': {
      // Go refuses unused imports
      const program = `func main() {\n${indent(body, '\t')}\n}\n${after}`;
      const imports = Object.keys(GO_IMPORTS).filter((name) => new RegExp(`\\b${name}\\.`).test(program));
      const list = imports.map((name) => `\t"${GO_IMPORTS[name]}"\n`).join('');
      return `package main\n\n${list ? `import (\n${list})\n\n` : ''}${title}${program}`;
    }
    case 'rust':
      return `include!("prelude.rs");\ninclude!("solution.rs");\n\n${title}fn main() {\n${indent(body, '    ')}\n}\n`;
    default:
      if (code === undefined) return `from solution import ${className}\n\n${title}${body}\n`;
      return `import itertools\nimport threading\nimport time\nimport unittest\n\nfrom solution import ${className}\n\n${title}def test(self):\n${indent(code, '    ')}\n\ntest(unittest.TestCase())\n${passed}\n`;
  }
}
