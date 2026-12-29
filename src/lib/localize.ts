import { camelCase, methodName, pascalCase } from './languages';
import { parameterTypes, rustArguments } from './harnesses/rust';

/**
 * The level descriptions are written for Python. This rewrites their code (method
 * and parameter names, values such as None, example calls) for another language,
 * so that there is one description to maintain and not one per language.
 */

export interface LocalizeContext {
  className: string;
  /** Method name -> parameter names, from the Python reference solution */
  methods: Map<string, string[]>;
  /** Data keys that keep their spelling in every language */
  keys: Set<string>;
  /** The reference solution of this level in the target language, for signatures */
  solution: string;
}

// ---- names and values --------------------------------------------------------

type Table = Record<string, string>;

const WORDS: Record<string, Table> = {
  kotlin: { None: 'null', True: 'true', False: 'false', RuntimeError: 'RuntimeException', int: 'Int' },
  java: { None: 'null', True: 'true', False: 'false', RuntimeError: 'RuntimeException' },
  typescript: { None: 'null', True: 'true', False: 'false', RuntimeError: 'Error', int: 'number' },
  go: { None: 'nil', True: 'true', False: 'false', RuntimeError: 'panic' },
  rust: { True: 'true', False: 'false', RuntimeError: 'panic', int: 'i64' },
};

/** Python snippets that don't translate word by word. */
const SNIPPETS: Record<string, Table> = {
  'name.startswith(prefix) and name.endswith(suffix)': {
    kotlin: 'name.startsWith(prefix) && name.endsWith(suffix)',
    java: 'name.startsWith(prefix) && name.endsWith(suffix)',
    typescript: 'name.startsWith(prefix) && name.endsWith(suffix)',
    go: 'strings.HasPrefix(name, prefix) && strings.HasSuffix(name, suffix)',
    rust: 'name.starts_with(prefix) && name.ends_with(suffix)',
  },
  'name[:-len(".compressed")]': {
    kotlin: 'name.removeSuffix(".compressed")',
    java: 'name.substring(0, name.length() - ".compressed".length())',
    typescript: 'name.slice(0, -".compressed".length)',
    go: 'strings.TrimSuffix(name, ".compressed")',
    rust: 'name.strip_suffix(".compressed")',
  },
  'len("log") >= len("log")': {
    kotlin: '"log".length >= "log".length',
    java: '"log".length() >= "log".length()',
    typescript: '"log".length >= "log".length',
    go: 'len("log") >= len("log")',
    rust: '"log".len() >= "log".len()',
  },
  'state.update(event.data)': {
    kotlin: 'state.putAll(event.data)',
    java: 'state.putAll(event.data())',
    typescript: 'Object.assign(state, event.data)',
    go: 'maps.Copy(state, event.data)',
    rust: 'state.extend(event.data.clone())',
  },
  '`heapq`': { kotlin: '`PriorityQueue`', java: '`PriorityQueue`', typescript: 'a binary heap', go: '`container/heap`', rust: '`BinaryHeap`' },
  '`bisect`': { kotlin: '`binarySearch`', java: '`Collections.binarySearch`', typescript: 'binary search', go: '`sort.Search`', rust: '`binary_search`' },
  '**You must default it** (e.g. `timestamp=None`)': {
    kotlin: '**Give it a default** (`timestamp: Int? = null`)',
    java: '**Keep the old form working** (overload the method)',
    typescript: '**Make it optional** (`timestamp?: number`)',
    go: '**Make it variadic** (`timestamp ...int`)',
    rust: '**Take it as an `Option`** (`timestamp: Option<i64>`)',
  },
  '`{"capacity": int, "current_load": int, "total_handled": int}`': {
    kotlin: '`Map<String, Int>` with the keys `"capacity"`, `"current_load"`, `"total_handled"`',
    java: '`Map<String, Integer>` with the keys `"capacity"`, `"current_load"`, `"total_handled"`',
    typescript: '`{"capacity": number, "current_load": number, "total_handled": number}`',
    go: '`map[string]int` with the keys `"capacity"`, `"current_load"`, `"total_handled"`',
    rust: '`HashMap<String, i64>` with the keys `"capacity"`, `"current_load"`, `"total_handled"`',
  },
  'Tuple ordering does the multi-level\nsort for free.': {
    kotlin: 'A comparator (`compareBy(..).thenByDescending(..)`) does the\nmulti-level sort.',
    java: 'A `Comparator` chain (`comparing(..).thenComparing(..)`) does the\nmulti-level sort.',
    typescript: 'A compare function that checks the three values in turn does the\nmulti-level sort.',
    go: 'A `Less` method that compares the three values in turn does the\nmulti-level sort.',
    rust: 'Tuple ordering does the multi-level\nsort for free (`Reverse` turns `BinaryHeap` into a min-heap).',
  },
  ' — standard Python semantics': { kotlin: '', java: '', typescript: '', go: '', rust: '' },
  'as a float': { kotlin: 'as an integer', java: 'as an integer', typescript: 'as a number', go: 'as an integer', rust: 'as an integer' },
};

function paramName(name: string, language: string): string {
  if (language === 'rust') return name;
  const camel = camelCase(name);
  return language === 'go' ? camel.replace(/Id(s?)(?![a-z])/g, 'ID$1') : camel;
}

/** A name or keyword as the language writes it. `call`: it is followed by "(" or is a bare method reference. */
function word(name: string, language: string, context: LocalizeContext, call: boolean): string {
  if (Object.hasOwn(WORDS[language], name)) return WORDS[language][name];
  if (call && context.methods.has(name)) return methodName(name, language);
  if (name === context.className || language === 'rust' || context.keys.has(name)) return name;
  if (name === '_at') return language === 'python' ? name : 'At';
  return /^[a-z][a-z0-9]*(_[a-z0-9]+)+$/.test(name) ? paramName(name, language) : name;
}

// ---- a small parser for the expressions used in the examples -----------------

type Node =
  | { kind: 'string' | 'number' | 'name'; text: string }
  | { kind: 'list'; items: Node[] }
  | { kind: 'dict'; entries: [Node, Node][] }
  | { kind: 'call'; object: string | null; name: string; args: { name?: string; value: Node }[] };

const TOKEN = /\s*("(?:[^"\\]|\\.)*"|\d+(?:\.\d+)?|[A-Za-z_]\w*|\.\.\.|\S)/y;

function tokenize(source: string): string[] {
  const tokens: string[] = [];
  TOKEN.lastIndex = 0;
  for (let match = TOKEN.exec(source); match; match = TOKEN.exec(source)) tokens.push(match[1]);
  return tokens;
}

/** Parse one expression; throws if it is something else. */
function parse(tokens: string[], at: { i: number }): Node {
  const next = () => {
    if (at.i >= tokens.length) throw new Error('unexpected end');
    return tokens[at.i++];
  };
  const eat = (token: string) => (tokens[at.i] === token ? (at.i++, true) : false);
  const list = <T>(close: string, item: () => T): T[] => {
    const items: T[] = [];
    while (!eat(close)) {
      items.push(item());
      if (!eat(',') && tokens[at.i] !== close) throw new Error('expected , or ' + close);
    }
    return items;
  };

  const token = next();
  if (token.startsWith('"')) return { kind: 'string', text: token };
  if (/^\d/.test(token)) return { kind: 'number', text: token };
  if (token === '[') return { kind: 'list', items: list(']', () => parse(tokens, at)) };
  if (token === '{') {
    return {
      kind: 'dict',
      entries: list('}', (): [Node, Node] => {
        const key = parse(tokens, at);
        if (!eat(':')) throw new Error('expected :');
        return [key, parse(tokens, at)];
      }),
    };
  }
  if (token === '...') return { kind: 'name', text: token };
  if (!/^[A-Za-z_]/.test(token)) throw new Error('unexpected ' + token);

  let object: string | null = null;
  let name = token;
  if (eat('.')) {
    object = token;
    name = next();
  }
  if (!eat('(')) {
    if (object) throw new Error('not a call');
    return { kind: 'name', text: name };
  }
  const args = list(')', () => {
    if (tokens[at.i + 1] === '=') {
      const keyword = next();
      at.i++;
      return { name: keyword, value: parse(tokens, at) };
    }
    return { value: parse(tokens, at) };
  });
  return { kind: 'call', object, name, args };
}

function parseAll(source: string): Node | null {
  const tokens = tokenize(source);
  const at = { i: 0 };
  try {
    const node = parse(tokens, at);
    return at.i === tokens.length ? node : null;
  } catch {
    return null;
  }
}

/** The plain value of a literal node, or undefined if it contains names. */
function valueOf(node: Node): unknown {
  if (node.kind === 'string') return JSON.parse(node.text);
  if (node.kind === 'number') return Number(node.text);
  if (node.kind === 'name') return { None: null, True: true, False: false }[node.text];
  if (node.kind === 'list') {
    const items = node.items.map(valueOf);
    return items.includes(undefined) ? undefined : items;
  }
  if (node.kind === 'dict') {
    const entries = node.entries.map(([k, v]) => [valueOf(k), valueOf(v)]);
    return entries.some((e) => e.includes(undefined)) ? undefined : Object.fromEntries(entries);
  }
  return undefined;
}

// ---- writing values ----------------------------------------------------------

function render(node: Node, language: string, context: LocalizeContext): string {
  const one = (n: Node) => render(n, language, context);
  switch (node.kind) {
    case 'string':
      return node.text;
    case 'number':
      // Balances are integers in the typed languages
      return node.text.replace(/\.0$/, '');
    case 'name':
      if (language === 'rust' && node.text === 'None') return 'None';
      return word(node.text, language, context, false);
    case 'list': {
      const items = node.items.map(one).join(', ');
      if (language === 'kotlin') return node.items.length ? `listOf(${items})` : 'emptyList()';
      if (language === 'java') return `List.of(${items})`;
      if (language === 'rust') {
        // A mixed list such as ["job", 2] is a tuple
        return new Set(node.items.map((i) => i.kind)).size > 1 ? `(${items})` : `vec![${items}]`;
      }
      if (language === 'go') {
        const type = node.items.every((i) => i.kind === 'string') ? 'string'
          : node.items.every((i) => i.kind === 'number') ? 'int'
          : node.items.every((i) => i.kind === 'dict') ? 'map[string]any'
          : 'any';
        return `[]${type}{${items}}`;
      }
      return `[${items}]`;
    }
    case 'dict': {
      const pairs = (format: (k: string, v: string) => string) =>
        node.entries.map(([k, v]) => format(one(k), one(v))).join(', ');
      if (language === 'kotlin') return node.entries.length ? `mapOf(${pairs((k, v) => `${k} to ${v}`)})` : 'emptyMap()';
      if (language === 'java') return `Map.of(${pairs((k, v) => `${k}, ${v}`)})`;
      if (language === 'go') return `map[string]any{${pairs((k, v) => `${k}: ${v}`)}}`;
      if (language === 'rust') {
        return node.entries.length ? `HashMap::from([${pairs((k, v) => `(${k}, ${v})`)}])` : 'HashMap::new()';
      }
      return `{${pairs((k, v) => `${k}: ${v}`)}}`;
    }
    case 'call': {
      const args = node.args
        .map((a) => (a.name ? `${paramName(a.name, language)} = ${one(a.value)}` : one(a.value)))
        .join(', ');
      const name = word(node.name, language, context, true);
      return `${node.object ? node.object + '.' : ''}${name}(${args})`;
    }
  }
}

// ---- free text: prose, comments, inline code ---------------------------------

/** Where the bracket opened at `start` closes, or -1. Brackets in strings don't count. */
function closing(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '"') {
      const end = text.indexOf('"', i + 1);
      if (end < 0) return -1;
      i = end;
    } else if ('[{('.includes(text[i])) depth++;
    else if (']})'.includes(text[i]) && --depth === 0) return i;
  }
  return -1;
}

const hasText = (node: Node): boolean =>
  node.kind === 'string' || node.kind === 'dict' || (node.kind === 'list' && node.items.some(hasText));

/**
 * Translate names and literals inside arbitrary text. Lists are only rewritten
 * when they hold text: "[start, end]" and "[5, 8]" are intervals.
 * `code`: the text is a code span, where a bare method name means the method.
 */
function translateText(text: string, language: string, context: LocalizeContext, code: boolean): string {
  let out = '';
  for (let i = 0; i < text.length; ) {
    const c = text[i];
    if (c === '[' || c === '{') {
      const end = closing(text, i);
      const node = end < 0 ? null : parseAll(text.slice(i, end + 1));
      const isValue = node && (hasText(node) || (node.kind === 'list' && !node.items.length));
      if (node && isValue) {
        out += render(node, language, context);
        i = end + 1;
        continue;
      }
    }
    if (c === '"') {
      const end = text.indexOf('"', i + 1);
      if (end >= 0) {
        out += text.slice(i, end + 1);
        i = end + 1;
        continue;
      }
    }
    const name = /^[A-Za-z_]\w*/.exec(text.slice(i))?.[0];
    if (name) {
      const call = text[i + name.length] === '(' || (code && text.trim() === name);
      out += word(name, language, context, call);
      i += name.length;
      continue;
    }
    const number = /^\d+(\.\d+)?/.exec(text.slice(i))?.[0];
    if (number) {
      out += code ? number.replace(/\.0$/, '') : number;
      i += number.length;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

// ---- example code blocks -----------------------------------------------------

/** The declaration of a method in the reference solution, for the "def ..." lines. */
function declarations(method: string, language: string, solution: string): string[] {
  const name = methodName(method, language);
  const patterns: Record<string, RegExp> = {
    kotlin: new RegExp(`^[ \\t]*fun ${name}\\([^)]*\\)[^{=\\n]*`, 'gm'),
    java: new RegExp(`^[ \\t]*public [^=\\n]*\\b${name}\\([^)]*\\)`, 'gm'),
    typescript: new RegExp(`^[ \\t]*${name}\\([^)]*\\)[^{\\n]*`, 'gm'),
    go: new RegExp(`^func \\([^)]*\\) ${name}\\([^)]*\\)[^{\\n]*`, 'gm'),
    rust: new RegExp(`^[ \\t]*(?:pub )?fn ${name}\\([^)]*\\)[^{\\n]*`, 'gm'),
  };
  return Array.from(solution.matchAll(patterns[language]), (m) => m[0].trim());
}

interface Block {
  /** Variables that hold a method's result, such as a payment id */
  results: Set<string>;
}

/** A variable passed on to another call: unwrap it where the type says it might be absent. */
const UNWRAP: Record<string, (name: string) => string> = {
  kotlin: (n) => `${n}!!`,
  typescript: (n) => `${n}!`,
  go: (n) => `*${n}`,
  rust: (n) => `${n}.as_deref().unwrap()`,
};

function callArguments(
  node: Node & { kind: 'call' },
  language: string,
  context: LocalizeContext,
  block: Block
): string[] {
  // Keyword arguments go to their position; only Python (and Kotlin) write their names
  const names = context.methods.get(node.name) ?? [];
  const args: (Node | undefined)[] = [];
  node.args.forEach((a, i) => {
    const at = a.name ? names.indexOf(a.name) : -1;
    args[at >= 0 ? at : i] = a.value;
  });
  const types = language === 'rust' ? parameterTypes(context.solution, context.className, node.name) : null;
  const count = Math.max(args.length, types?.length ?? 0);
  return Array.from({ length: count }, (_, i) => {
    const arg = args[i];
    if (!arg) return language === 'rust' ? 'None' : word('None', language, context, false);
    if (arg.kind === 'name' && block.results.has(arg.text)) return UNWRAP[language]?.(arg.text) ?? arg.text;
    const value = valueOf(arg);
    if (types?.[i] && value !== undefined) {
      return rustArguments([value], [types[i]])[0]
        .replace(/String::from\(("(?:[^"\\]|\\.)*")\)/g, '$1.into()')
        .replace(/std::collections::/g, '');
    }
    return render(arg, language, context);
  });
}

function statement(source: string, language: string, context: LocalizeContext, block: Block): string | null {
  const assignment = /^([a-z_]\w*)\s*=\s*(.+)$/.exec(source);
  const node = parseAll(assignment ? assignment[2] : source);
  if (!node || node.kind !== 'call') return null;

  let call: string;
  if (!node.object && node.name === context.className) {
    call = language === 'java' || language === 'typescript' ? `new ${node.name}()`
      : language === 'go' ? `New${pascalCase(node.name)}()`
      : language === 'rust' ? `${node.name}::new()`
      : `${node.name}()`;
  } else {
    const name = word(node.name, language, context, true);
    call = `${node.object ? node.object + '.' : ''}${name}(${callArguments(node, language, context, block).join(', ')})`;
  }

  const semicolon = language === 'java' || language === 'typescript' || language === 'rust' ? ';' : '';
  if (!assignment) return call + semicolon;

  const variable = assignment[1];
  const constructs = !node.object && node.name === context.className;
  if (!constructs) block.results.add(variable);
  const declared = {
    kotlin: `val ${variable} = ${call}`,
    java: `var ${variable} = ${call}`,
    typescript: `const ${variable} = ${call}`,
    go: `${variable} := ${call}`,
    rust: `let ${constructs ? 'mut ' : ''}${variable} = ${call}`,
  }[language];
  return declared + semicolon;
}

/** Where the comment of a line of Python starts. */
function commentStart(line: string): number {
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') i = line.indexOf('"', i + 1) < 0 ? line.length : line.indexOf('"', i + 1);
    else if (line[i] === '#') return i;
  }
  return -1;
}

function translateCode(code: string, language: string, context: LocalizeContext): string {
  const block: Block = { results: new Set() };
  const lines = code.split('\n').flatMap((line) => {
    const hash = commentStart(line);
    const source = (hash < 0 ? line : line.slice(0, hash)).trimEnd();
    const comment = hash < 0 ? '' : '//' + translateText(line.slice(hash + 1), language, context, true);

    const def = /^def (\w+)\(self\b/.exec(source);
    if (def) {
      const found = declarations(def[1], language, context.solution);
      if (found.length) return found;
    }

    const code = source.trimStart();
    const translated = code
      ? statement(code, language, context, block) ?? translateText(code, language, context, true)
      : '';
    // Keep the comments of a block in one column
    const gap = source && comment ? ' '.repeat(Math.max(2, hash - translated.length)) : line.slice(0, Math.max(0, hash));
    return [translated + (comment ? gap + comment : '')];
  });
  return lines.join('\n');
}

// ---- markdown ----------------------------------------------------------------

function translateProse(prose: string, language: string, context: LocalizeContext): string {
  // Code spans and the text between them
  return prose
    .split(/(`[^`\n]+`)/)
    .map((part, i) => {
      if (i % 2) return '`' + translateText(part.slice(1, -1), language, context, true) + '`';
      return translateText(part, language, context, false)
        .replace(/\bdicts\b/g, language === 'typescript' ? 'objects' : 'maps')
        .replace(/\bdict\b/g, language === 'typescript' ? 'object' : 'map');
    })
    .join('');
}

export function localizeMarkdown(markdown: string, language: string, context: LocalizeContext): string {
  if (!Object.hasOwn(WORDS, language)) return markdown;

  // Put aside what is translated as a whole, so that the passes below leave it alone
  const kept: string[] = [];
  const keep = (text: string) => `\u0000${kept.push(text) - 1}\u0000`;
  let text = markdown.replace(/\r\n/g, '\n');
  for (const [python, translations] of Object.entries(SNIPPETS)) {
    text = text.split(python).join(keep(translations[language]));
  }

  return text
    .split(/^(```[\s\S]*?^```)$/m)
    .map((part, i) => {
      if (i % 2 === 0) return translateProse(part, language, context);
      const body = part.slice(part.indexOf('\n') + 1, -3);
      return `\`\`\`${language}\n${translateCode(body, language, context)}\`\`\``;
    })
    .join('')
    .replace(/\u0000(\d+)\u0000/g, (_, n) => kept[Number(n)]);
}
