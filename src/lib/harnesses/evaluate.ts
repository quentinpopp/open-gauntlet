import type { TestCase } from '@/types';

/**
 * The compiled and TypeScript harnesses compare nothing themselves: they replay
 * the operations and report what came back, and the comparison happens here.
 */
export interface RawResult {
  actuals: unknown[];
  error: string | null;
  stdout: string;
}

/** With nilIsEmpty (Go), a returned null also matches an expected empty list or object. */
function jsonEquals(a: unknown, b: unknown, nilIsEmpty: boolean): boolean {
  if (a === b) return true;
  if (nilIsEmpty && b === null && typeof a === 'object' && a !== null && Object.keys(a).length === 0) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const aKeys = Object.keys(a);
  if (aKeys.length !== Object.keys(b).length) return false;
  return aKeys.every(
    (k) => k in b && jsonEquals((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], nilIsEmpty)
  );
}

export interface HarnessResult {
  name: string;
  passed: boolean;
  expected: string;
  actual: string;
  index: number;
  mismatch_index?: number;
  mismatch_expected?: string;
  mismatch_actual?: string;
  mismatch_operation?: (string | number | boolean | null)[];
  stdout?: string;
}

/** Turn a raw result into the shape that the Python harness prints. */
export function evaluateResult(r: RawResult, tc: TestCase, index: number, nilIsEmpty = false): HarnessResult {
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
  let mismatch = expected.findIndex((e, j) => j >= r.actuals.length || !jsonEquals(e, r.actuals[j], nilIsEmpty));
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
}
