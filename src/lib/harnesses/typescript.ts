import { camelCase } from '../languages';
import type { TestCase } from '@/types';

/**
 * TypeScript test harness. It is appended to the solution before transpiling, so
 * it needs no import; its own names start with __ to stay out of the way.
 */
export function generateTypeScriptHarness(className: string, testCases: TestCase[]): string {
  const tests = testCases
    .map((tc) => tc.code
      ? `{ code: () => {
${tc.code.typescript ?? 'throw new Error("This test has no TypeScript version");'}
} }`
      : `{ operations: ${JSON.stringify(tc.operations.map((op) => [camelCase(String(op[0])), String(op[0]), ...op.slice(1)]))} }`)
    .join(',\n');

  return `
// Values are compared by their JSON form; maps and sets count as objects and lists
function __plain(value: any): any {
  if (value === undefined || value === null) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : String(value);
  if (typeof value !== 'object') return value;
  if (value instanceof Map) value = Object.fromEntries(value);
  if (Array.isArray(value) || value instanceof Set) return Array.from(value, __plain);
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, __plain(value[key])]));
}
function __json(value: any): string {
  return JSON.stringify(__plain(value));
}

// Assertions for tests written as code
function assertEquals(expected: any, actual: any) {
  const e = __json(expected);
  const a = __json(actual);
  if (e !== a) throw new Error('AssertionError: expected ' + e + ', got ' + a);
}
function assertNull(actual: any) {
  assertEquals(null, actual);
}
function assertRaises(block: () => unknown) {
  try {
    block();
  } catch (thrown) {
    // Errors thrown on purpose count; crashes such as a TypeError do not
    if (thrown instanceof TypeError || thrown instanceof ReferenceError || thrown instanceof RangeError) throw thrown;
    return;
  }
  throw new Error('AssertionError: expected an Error, but nothing was thrown');
}
function assertFasterThan(start: number, limit: number) {
  const seconds = (performance.now() - start) / 1000;
  if (seconds >= limit) throw new Error('AssertionError: took ' + seconds.toFixed(2) + 's, limit is ' + limit + 's');
}

function __describe(thrown: any): string {
  if (!(thrown instanceof Error)) return String(thrown);
  // The solution comes first in the bundle, so its line numbers are unchanged
  const line = /\\.bundle\\.ts:(\\d+)/.exec(thrown.stack ?? '')?.[1];
  const message = thrown.name + ': ' + thrown.message;
  return line && Number(line) <= __solutionLines ? message + ' (line ' + line + ')' : message;
}

const __tests: any[] = [
${tests}
];

const __fs = require('fs');
const __solutionLines: number = __fs.readFileSync('solution.ts', 'utf-8').split('\\n').length;
// Written at once, even if an endless loop follows
function __report(text: string) {
  let data = Buffer.from('\\n' + text + '\\n');
  while (data.length > 0) {
    try {
      data = data.subarray(__fs.writeSync(1, data));
    } catch (error: any) {
      if (error.code !== 'EAGAIN') throw error;
    }
  }
}
for (let __index = Number(process.env.GAUNTLET_FIRST_TEST ?? 0); __index < __tests.length; __index++) {
  const test = __tests[__index];
  __report('__HARNESS_TEST__ ' + __index);
  const write = process.stdout.write;
  let stdout = '';
  process.stdout.write = ((chunk: any) => {
    stdout += String(chunk);
    return true;
  }) as any;
  // console.log goes through process.stdout.write; console.error and warn should show up too
  const error = console.error;
  console.error = console.warn = console.log;
  const actuals: any[] = [];
  let failure: string | null = null;
  try {
    if (test.code) test.code();
    let instance: any = null;
    for (const [name, snake, ...args] of test.operations ?? []) {
      if (snake === 'init') {
        instance = new (${className} as any)(...args);
        actuals.push(null);
      } else {
        const method = instance[name] ?? instance[snake];
        if (typeof method !== 'function') throw new Error('No method ' + name + ' in ${className}');
        // Copied right away so later mutations can't change earlier results
        actuals.push(__plain(method.apply(instance, structuredClone(args))));
      }
    }
  } catch (thrown) {
    failure = __describe(thrown);
  } finally {
    process.stdout.write = write;
    console.error = console.warn = error;
  }
  __report('__HARNESS_RESULT__ ' + __index + ' ' + JSON.stringify({ actuals, error: failure, stdout }));
}
`;
}
