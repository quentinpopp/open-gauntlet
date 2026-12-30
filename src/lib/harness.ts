import type { TestCase } from '@/types';
import { generateGoHarness } from './harnesses/go';
import { generateJavaHarness } from './harnesses/java';
import { generateKotlinHarness } from './harnesses/kotlin';
import { generateRustHarness } from './harnesses/rust';
import { generateTypeScriptHarness } from './harnesses/typescript';

/**
 * Generate a Python test harness that imports the user's solution class,
 * replays operations from test cases, and outputs one line of JSON per test.
 * See test-runner.ts for the format all harnesses share.
 *
 * The harness runs alongside `solution.py` via local execution.
 * It handles: init (constructor), method calls with args, return value capture,
 * exception catching per test case.
 *
 * Test data is base64-encoded to avoid string escaping issues.
 */
export function generatePythonHarness(
  className: string,
  testCases: TestCase[]
): string {
  const serializedTests = JSON.stringify(
    testCases.map((tc, i) => ({
      name: tc.name,
      operations: tc.operations,
      expected: tc.expected,
      code: tc.code?.python,
      hidden: false,
      index: i,
    }))
  );

  // Base64 encode to completely avoid string escaping issues
  const b64 = Buffer.from(serializedTests).toString('base64');

  return `import json
import sys
import io
import base64
import traceback
import itertools
import os
import textwrap
import threading
import time
import unittest
sys.path.insert(0, '.')

from solution import ${className}

test_cases = json.loads(base64.b64decode("${b64}").decode("utf-8"))

def normalize(val):
    """Normalize a Python return value to JSON-compatible type for comparison.
    Ensures Python values match JSON-native expected values from test files."""
    if val is None:
        return None
    if isinstance(val, bool):
        return val
    if isinstance(val, (int, float)):
        return val
    if isinstance(val, str):
        return val
    if isinstance(val, (list, tuple)):
        return [normalize(v) for v in val]
    if isinstance(val, dict):
        return {str(k): normalize(v) for k, v in val.items()}
    return str(val)

def run_code_test(tc):
    """Run a test written as the body of a unittest method."""
    old_stdout = sys.stdout
    sys.stdout = captured = io.StringIO()
    failure = None
    try:
        scope = {"${className}": ${className}, "itertools": itertools, "threading": threading, "time": time}
        exec("def test(self):\\n" + textwrap.indent(tc["code"], "    "), scope)
        scope["test"](unittest.TestCase())
    except Exception as e:
        lines = [f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename.endswith("solution.py")]
        failure = f"{type(e).__name__}: {e}" + (f" (line {lines[-1]})" if lines else "")
    finally:
        sys.stdout = old_stdout
    result = {"name": tc["name"], "passed": failure is None, "expected": "passes",
              "actual": "passes" if failure is None else failure, "index": tc["index"], "stdout": captured.getvalue()}
    if failure is not None:
        result["mismatch_expected"] = json.dumps("passes")
        result["mismatch_actual"] = json.dumps(failure)
    return result

def report(result):
    print(f"\\n__HARNESS_RESULT__ {result['index']} {json.dumps(result)}", flush=True)

for tc in test_cases[int(os.environ.get("GAUNTLET_FIRST_TEST", 0)):]:
    print(f"\\n__HARNESS_TEST__ {tc['index']}", flush=True)
    if tc.get("code") is not None:
        report(run_code_test(tc))
        continue

    _old_stdout = sys.stdout
    sys.stdout = _captured = io.StringIO()
    actuals = []
    instance = None
    runtime_error = None

    for op in tc["operations"]:
        method_name = op[0]
        args = op[1:]
        try:
            if method_name == "init":
                instance = ${className}(*args)
                actuals.append(None)
            else:
                ret = getattr(instance, method_name)(*args)
                actuals.append(normalize(ret))
        except Exception as e:
            tb = traceback.extract_tb(sys.exc_info()[2])
            loc = ""
            for frame in reversed(tb):
                if frame.filename.endswith("solution.py"):
                    loc = f" (line {frame.lineno})"
                    break
            runtime_error = str(e) + loc
            break

    expected = tc["expected"]
    all_passed = True
    mismatch_index = None

    if runtime_error is not None:
        all_passed = False
        mismatch_index = len(actuals)
    else:
        for j in range(len(expected)):
            if j < len(actuals):
                if expected[j] != actuals[j]:
                    if mismatch_index is None:
                        mismatch_index = j
                    all_passed = False
            else:
                if mismatch_index is None:
                    mismatch_index = j
                all_passed = False

    sys.stdout = _old_stdout
    _stdout_text = _captured.getvalue()

    result_obj = {
        "name": tc["name"],
        "passed": all_passed,
        "expected": json.dumps(expected),
        "actual": json.dumps(actuals),
        "index": tc["index"],
        "stdout": _stdout_text
    }
    if mismatch_index is not None:
        result_obj["mismatch_index"] = mismatch_index
        if runtime_error is not None:
            result_obj["mismatch_expected"] = json.dumps(expected[mismatch_index] if mismatch_index < len(expected) else None)
            result_obj["mismatch_actual"] = json.dumps("Error: " + runtime_error)
        else:
            result_obj["mismatch_expected"] = json.dumps(expected[mismatch_index] if mismatch_index < len(expected) else None)
            result_obj["mismatch_actual"] = json.dumps(actuals[mismatch_index] if mismatch_index < len(actuals) else None)
        if mismatch_index < len(tc["operations"]):
            result_obj["mismatch_operation"] = tc["operations"][mismatch_index]
    report(result_obj)
`;
}

const GENERATORS: Record<string, (className: string, testCases: TestCase[], solution: string) => string> = {
  python: generatePythonHarness,
  kotlin: generateKotlinHarness,
  java: generateJavaHarness,
  typescript: generateTypeScriptHarness,
  go: generateGoHarness,
  rust: generateRustHarness,
};

/** The Rust harness reads the solution's signatures; the others ignore it. */
export function generateHarness(language: string, className: string, testCases: TestCase[], solution: string): string {
  if (!Object.hasOwn(GENERATORS, language)) throw new Error(`Unsupported language: ${language}`);
  return GENERATORS[language](className, testCases, solution);
}

/** Message for a run that produced no test results. */
export function explainFailure(
  language: string,
  testCases: TestCase[],
  result: { stderr: string; timedOut: boolean; compileFailed?: boolean }
): string {
  if (result.timedOut) {
    return 'Time limit exceeded: the program was stopped before its first test. ' +
      'Look for an endless loop in code that runs when your solution is loaded.';
  }
  // Tests written as code are compiled together with the solution and call it directly
  if (result.compileFailed && testCases.some((tc) => tc.code) && /harness\.(kt|java|go|rs)/.test(result.stderr)) {
    return 'The tests do not compile against your solution. All methods of this level must exist ' +
      'with the names and types shown in the starter code.\n\n' + result.stderr;
  }
  return result.stderr || 'Could not run tests. Check for syntax or runtime errors.';
}
