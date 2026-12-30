import type { TestCase } from '@/types';

/**
 * Rust test harness. Rust has no reflection, so each operation becomes a real
 * method call; the argument types are read from the solution's signatures. Only
 * the methods this level's tests use are referenced.
 */

/** Written next to the solution as prelude.rs, which the harness and custom tests include. */
export const RUST_PRELUDE = `/// A JSON-like value, for payloads with mixed types.
#[derive(Clone, Debug, PartialEq)]
pub enum Value {
    Null,
    Bool(bool),
    Int(i64),
    Float(f64),
    Str(String),
    List(Vec<Value>),
    Map(std::collections::HashMap<String, Value>),
}

// Turns a value into JSON text. Maps are sorted, so equal values have equal text
trait __Json {
    fn json(&self) -> String;
}

fn __json<T: __Json + ?Sized>(value: &T) -> String {
    value.json()
}

fn __quote(value: &str) -> String {
    let mut out = String::from("\\"");
    for c in value.chars() {
        match c {
            '"' | '\\\\' => {
                out.push('\\\\');
                out.push(c);
            }
            c if (c as u32) < 32 => out.push_str(&format!("\\\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

macro_rules! __display_json {
    ($($t:ty),*) => {$(impl __Json for $t {
        fn json(&self) -> String { self.to_string() }
    })*};
}
__display_json!(bool, i8, i16, i32, i64, i128, isize, u8, u16, u32, u64, u128, usize);

impl __Json for f64 {
    fn json(&self) -> String {
        if self.is_finite() { self.to_string() } else { __quote(&self.to_string()) }
    }
}
impl __Json for f32 {
    fn json(&self) -> String { __Json::json(&(*self as f64)) }
}
impl __Json for str {
    fn json(&self) -> String { __quote(self) }
}
impl __Json for String {
    fn json(&self) -> String { __quote(self) }
}
impl __Json for char {
    fn json(&self) -> String { __quote(&self.to_string()) }
}
impl __Json for () {
    fn json(&self) -> String { "null".into() }
}
impl<T: __Json + ?Sized> __Json for &T {
    fn json(&self) -> String { (**self).json() }
}
impl<T: __Json + ?Sized> __Json for Box<T> {
    fn json(&self) -> String { (**self).json() }
}
impl<T: __Json + ?Sized> __Json for std::sync::Arc<T> {
    fn json(&self) -> String { (**self).json() }
}
impl<T: __Json + ?Sized> __Json for std::rc::Rc<T> {
    fn json(&self) -> String { (**self).json() }
}
impl<T: __Json> __Json for Option<T> {
    fn json(&self) -> String { self.as_ref().map_or("null".into(), __Json::json) }
}

fn __list<'a, T: __Json + 'a>(items: impl Iterator<Item = &'a T>) -> String {
    format!("[{}]", items.map(__Json::json).collect::<Vec<_>>().join(","))
}
impl<T: __Json> __Json for Vec<T> {
    fn json(&self) -> String { __list(self.iter()) }
}
impl<T: __Json> __Json for [T] {
    fn json(&self) -> String { __list(self.iter()) }
}
impl<T: __Json, const N: usize> __Json for [T; N] {
    fn json(&self) -> String { __list(self.iter()) }
}
impl<T: __Json> __Json for std::collections::VecDeque<T> {
    fn json(&self) -> String { __list(self.iter()) }
}
impl<T: __Json> __Json for std::collections::BTreeSet<T> {
    fn json(&self) -> String { __list(self.iter()) }
}

fn __object<'a, K: std::fmt::Display + 'a, V: __Json + 'a>(entries: impl Iterator<Item = (&'a K, &'a V)>) -> String {
    let mut sorted: Vec<(String, String)> = entries.map(|(k, v)| (k.to_string(), v.json())).collect();
    sorted.sort();
    let body: Vec<String> = sorted.iter().map(|(k, v)| format!("{}:{}", __quote(k), v)).collect();
    format!("{{{}}}", body.join(","))
}
impl<K: std::fmt::Display, V: __Json, S> __Json for std::collections::HashMap<K, V, S> {
    fn json(&self) -> String { __object(self.iter()) }
}
impl<K: std::fmt::Display, V: __Json> __Json for std::collections::BTreeMap<K, V> {
    fn json(&self) -> String { __object(self.iter()) }
}
impl<A: __Json, B: __Json> __Json for (A, B) {
    fn json(&self) -> String { format!("[{},{}]", self.0.json(), self.1.json()) }
}
impl<A: __Json, B: __Json, C: __Json> __Json for (A, B, C) {
    fn json(&self) -> String { format!("[{},{},{}]", self.0.json(), self.1.json(), self.2.json()) }
}
impl __Json for Value {
    fn json(&self) -> String {
        match self {
            Value::Null => "null".into(),
            Value::Bool(v) => __Json::json(v),
            Value::Int(v) => __Json::json(v),
            Value::Float(v) => __Json::json(v),
            Value::Str(v) => __Json::json(v),
            Value::List(v) => __Json::json(v),
            Value::Map(v) => __Json::json(v),
        }
    }
}

// Assertions for tests written as code; values are compared by their JSON form
macro_rules! assert_same {
    ($expected:expr, $actual:expr) => {{
        let (e, a) = (__json(&$expected), __json(&$actual));
        if e != a {
            panic!("AssertionError: expected {}, got {}", e, a);
        }
    }};
}

macro_rules! assert_none {
    ($actual:expr) => {
        assert_same!(None::<i64>, $actual)
    };
}

// Panics raised on purpose count; crashes such as unwrap() on None or a bad index do not
macro_rules! assert_raises {
    ($call:expr) => {{
        match std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            $call;
        })) {
            Ok(_) => panic!("AssertionError: expected a panic, but nothing was raised"),
            Err(payload) => {
                let message = __message(&payload);
                if message.starts_with("called \`") || message.starts_with("index out of bounds")
                    || message.starts_with("attempt to ") || message.starts_with("not yet implemented") {
                    std::panic::resume_unwind(payload);
                }
            }
        }
    }};
}

fn __message(payload: &Box<dyn std::any::Any + Send>) -> String {
    payload
        .downcast_ref::<&str>()
        .map(|s| s.to_string())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "panic".to_string())
}

fn assert_faster_than(start: std::time::Instant, limit: f64) {
    let seconds = start.elapsed().as_secs_f64();
    if seconds >= limit {
        panic!("AssertionError: took {:.2}s, limit is {:.1}s", seconds, limit);
    }
}
`;

function rustString(value: string): string {
  const escapes: Record<string, string> = { '\n': '\\n', '\r': '\\r', '\t': '\\t', '\\': '\\\\', '"': '\\"' };
  return `"${value.replace(/[\\"\u0000-\u001f]/g, (c) => escapes[c] ?? `\\u{${c.charCodeAt(0).toString(16)}}`)}"`;
}

function valueLiteral(value: unknown): string {
  if (value === null) return 'Value::Null';
  if (typeof value === 'string') return `Value::Str(String::from(${rustString(value)}))`;
  if (typeof value === 'boolean') return `Value::Bool(${value})`;
  if (typeof value === 'number') return Number.isInteger(value) ? `Value::Int(${value})` : `Value::Float(${value})`;
  if (Array.isArray(value)) return `Value::List(vec![${value.map(valueLiteral).join(', ')}])`;
  return `Value::Map(${mapLiteral(value as object, 'String', 'Value', 'HashMap')})`;
}

function mapLiteral(value: object, keyType: string, valueType: string, kind: string): string {
  const entries = Object.entries(value).map(([k, v]) => `(${literal(k, keyType)}, ${literal(v, valueType)})`);
  return entries.length
    ? `std::collections::${kind}::from([${entries.join(', ')}])`
    : `std::collections::${kind}::new()`;
}

/** Split at commas that are not nested in brackets. */
function splitTypes(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const c of list) {
    if ('<(['.includes(c)) depth++;
    if ('>)]'.includes(c)) depth--;
    if (c === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else current += c;
  }
  parts.push(current);
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** The literal for a test value, written for the parameter type the solution declares. */
function literal(value: unknown, type: string): string {
  const t = type.replace(/&\s*('\w+\s+)?(mut\s+)?/, '&').trim();
  const option = /^Option\s*<(.*)>$/.exec(t);
  if (option) return value === null ? 'None' : `Some(${literal(value, option[1])})`;
  // A reference to an owned type: borrow a temporary
  if (/^&(String\b|Option\b)/.test(t)) return `&${literal(value, t.slice(1))}`;
  if (t === '&str') return typeof value === 'string' ? rustString(value) : String(value);
  if (t === 'String') return `String::from(${rustString(String(value))})`;
  if (/^&?Value$/.test(t)) return (t.startsWith('&') ? '&' : '') + valueLiteral(value);
  if (/^f(32|64)$/.test(t)) return Number.isInteger(value) ? `${value}.0` : String(value);
  const list = /^(&)?(?:Vec\s*<(.*)>|\[(.*)\])$/.exec(t);
  if (list && Array.isArray(value)) {
    const items = value.map((v) => literal(v, list[2] ?? list[3])).join(', ');
    return list[3] !== undefined ? `&[${items}]` : `${list[1] ?? ''}vec![${items}]`;
  }
  const map = /^(&)?(HashMap|BTreeMap)\s*<(.*)>$/.exec(t);
  if (map && typeof value === 'object' && value !== null) {
    const [keyType, valueType] = splitTypes(map[3]);
    return (map[1] ?? '') + mapLiteral(value, keyType, valueType, map[2]);
  }
  // Types this harness doesn't know: guess by the value and let the compiler decide
  if (typeof value === 'object' && value !== null) {
    return Array.isArray(value) ? `vec![${value.map((v) => literal(v, '')).join(', ')}]` : mapLiteral(value, 'String', 'Value', 'HashMap');
  }
  if (typeof value === 'string') return rustString(value);
  return value === null ? 'None' : String(value);
}

/** The code without comments and with empty strings, so that brackets and names in them don't count. */
export function codeOnly(source: string): string {
  return source.replace(
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|r(#*)"[\s\S]*?"\1|"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\\n]|\\.)'/g,
    (match) => (match.startsWith('/') ? ' ' : '""')
  );
}

/** The index after the bracket that closes the one before `start`. */
export function blockEnd(code: string, start: number, open: string, close: string): number {
  let depth = 1;
  let end = start;
  for (; end < code.length && depth > 0; end++) {
    if (code[end] === open) depth++;
    if (code[end] === close) depth--;
  }
  return end;
}

/** The bodies of all `impl` blocks of this type, inherent ones first. Other types may use the same method names. */
export function implBlocks(code: string, typeName: string): string[] {
  const header = new RegExp(`\\bimpl(?:\\s*<[^{;]*?>)?\\s+([\\w:]+(?:\\s*<[^{;]*?>)?\\s+for\\s+)?${typeName}\\b[^{;]*\\{`, 'g');
  return Array.from(code.matchAll(header))
    .sort((a, b) => Number(!!a[1]) - Number(!!b[1]))
    .map((match) => {
      const start = match.index + match[0].length;
      return code.slice(start, blockEnd(code, start, '{', '}') - 1);
    });
}

/** Parameter types (without self) of this method of the class. */
export function parameterTypes(solution: string, className: string, method: string): string[] | null {
  const code = codeOnly(solution);
  const signature = new RegExp(`\\bfn\\s+(?:r#)?${method}\\b[^(]*\\(`);
  let params: string | null = null;
  for (const block of implBlocks(code, className)) {
    const match = signature.exec(block);
    if (!match) continue;
    const start = match.index + match[0].length;
    params = block.slice(start, blockEnd(block, start, '(', ')') - 1);
    break;
  }
  if (params === null) return null;
  // Simple `type Name = ...;` aliases, such as `type Data = HashMap<String, Value>;`
  const aliases = new Map(Array.from(code.matchAll(/\btype\s+(\w+)\s*=\s*([^;]+);/g), (m) => [m[1], m[2].trim()]));
  const resolve = (type: string) =>
    type.replace(/\b\w+\b/g, (word) => aliases.get(word) ?? word);
  return splitTypes(params)
    .filter((p) => !/^&?\s*('\w+\s+)?(mut\s+)?self\b/.test(p))
    .map((p) => resolve(p.slice(p.indexOf(':') + 1).trim()));
}

/** The arguments of a call as Rust source, matching the solution's signature. */
export function rustArguments(args: unknown[], types: string[] | null | undefined): string[] {
  // Parameters the test leaves out must be optional
  const count = Math.max(args.length, types?.length ?? 0);
  return Array.from({ length: count }, (_, i) => (i < args.length ? literal(args[i], types?.[i] ?? '') : 'None'));
}

export function generateRustHarness(className: string, testCases: TestCase[], solution: string): string {
  const signatures = new Map<string, string[] | null>();
  const call = (op: (string | number | boolean | null)[]) => {
    const [name, ...args] = op as [string, ...unknown[]];
    if (name === 'init') return `let mut instance = ${className}::new();\n    __actuals.borrow_mut().push("null".into());`;
    if (!signatures.has(name)) signatures.set(name, parameterTypes(solution, className, name));
    const literals = rustArguments(args, signatures.get(name));
    // "type" and "move" are keywords
    const method = name === 'move' || name === 'type' ? `r#${name}` : name;
    return `{ let result = instance.${method}(${literals.join(', ')}); __actuals.borrow_mut().push(__json(&result)); }`;
  };

  const testFunctions = testCases
    .map((tc, i) => `fn __test${i}(__actuals: &std::cell::RefCell<Vec<String>>) {
    ${tc.code ? tc.code.rust ?? 'panic!("This test has no Rust version");' : tc.operations.map(call).join('\n    ')}
}`)
    .join('\n\n');

  return `include!("prelude.rs");
include!("solution.rs");

${testFunctions}

static __LINE: std::sync::Mutex<Option<u32>> = std::sync::Mutex::new(None);

fn __run(test: fn(&std::cell::RefCell<Vec<String>>)) -> String {
    *__LINE.lock().unwrap_or_else(|e| e.into_inner()) = None;
    let actuals = std::cell::RefCell::new(Vec::new());
    let error = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| test(&actuals))).err().map(|payload| {
        let mut message = __message(&payload);
        if let Some(line) = *__LINE.lock().unwrap_or_else(|e| e.into_inner()) {
            message.push_str(&format!(" (line {line})"));
        }
        __quote(&message)
    });
    format!(
        "{{\\"actuals\\":[{}],\\"error\\":{},\\"stdout\\":\\"\\"}}",
        actuals.borrow().join(","),
        error.unwrap_or_else(|| "null".into())
    )
}

fn main() {
    // Remember where the solution panicked instead of printing it
    std::panic::set_hook(Box::new(|info| {
        if let Some(location) = info.location() {
            if location.file().ends_with("solution.rs") {
                *__LINE.lock().unwrap_or_else(|e| e.into_inner()) = Some(location.line());
            }
        }
    }));
    let tests: Vec<fn(&std::cell::RefCell<Vec<String>>)> = vec![
${testCases.map((_, i) => `        __test${i},`).join('\n')}
    ];
    let first = std::env::var("GAUNTLET_FIRST_TEST").ok().and_then(|v| v.parse().ok()).unwrap_or(0);
    for (i, test) in tests.iter().enumerate().skip(first) {
        println!("\\n__HARNESS_TEST__ {i}");
        let result = __run(*test);
        println!("\\n__HARNESS_RESULT__ {i} {result}");
    }
}
`;
}
