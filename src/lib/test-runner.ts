import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { TestCase } from '@/types';
import { prepare, type Program } from './executor';
import { explainFailure, generateHarness } from './harness';
import { evaluateResult, type HarnessResult } from './harnesses/evaluate';
import { extensionOf } from './languages';

/**
 * Runs a level's tests, each with its own time limit.
 *
 * All harnesses run the tests in order and print a line when one starts and one
 * with its result:
 *
 *   __HARNESS_TEST__ 3
 *   __HARNESS_RESULT__ 3 {"actuals": [..], "error": null, "stdout": ".."}
 *
 * If a test takes too long or brings the program down, the program is started
 * again at the next test (GAUNTLET_FIRST_TEST), so the others still get a result.
 */

const TEST_LIMIT_S = 5;
/** For load tests: they measure themselves, with limits of up to 5 seconds after their setup. */
const LOAD_TEST_LIMIT_S = 15;
/** Starting the program, up to its first test. */
const START_LIMIT_S = 30;
/** Give up after this many, or a level where everything hangs would take minutes. */
const MAX_TIMEOUTS = 6;
/** An endless loop can print a lot. */
const MAX_OUTPUT = 100_000;
/** For the line with a test's result, which includes what the test printed. */
const MAX_RESULT = 10_000_000;

export interface TestRun {
  /** null if no test could be started; stderr says why */
  results: HarnessResult[] | null;
  /** What the solution printed outside of the tests */
  stdout: string;
  stderr: string;
  exitCode: number;
  executionTime: number;
  timedOut: boolean;
}

export function timeLimitOf(test: TestCase): number {
  const measuresTime = Object.values(test.code ?? {}).some((code) => /assertFasterThan|assert_faster_than|assertLess/.test(code));
  return measuresTime ? LOAD_TEST_LIMIT_S : TEST_LIMIT_S;
}

interface Attempt {
  /** The JSON each finished test reported */
  finished: Map<number, string>;
  /** The test that was running when the program ended */
  unfinished: number | null;
  /** Printed directly to the console, by test; before the first one under -1 */
  output: Map<number, string>;
  stderr: string;
  exitCode: number;
  timedOut: boolean;
}

function kill(child: ChildProcess) {
  // On Windows, python can be a launcher whose child does the work
  if (process.platform === 'win32' && child.pid) {
    execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], () => child.kill());
  } else {
    child.kill('SIGKILL');
  }
}

/** Run the program from this test on, until it ends or a test exceeds its limit. */
function attempt(program: Program, cwd: string, tests: TestCase[], first: number): Promise<Attempt> {
  return new Promise((resolve, reject) => {
    const child = spawn(program.command, program.args, {
      cwd,
      env: { ...program.env, GAUNTLET_FIRST_TEST: String(first) },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const result: Attempt = {
      finished: new Map(), unfinished: null, output: new Map(), stderr: '', exitCode: 1, timedOut: false,
    };

    let timer: NodeJS.Timeout;
    const limit = (seconds: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        result.timedOut = true;
        kill(child);
      }, seconds * 1000);
    };
    limit(START_LIMIT_S);

    let printing = -1;
    const print = (text: string) => {
      const before = result.output.get(printing) ?? '';
      if (before.length < MAX_OUTPUT) result.output.set(printing, (before + text).slice(0, MAX_OUTPUT));
    };

    const readLine = (line: string) => {
      // Whatever still arrives after the limit doesn't count
      const marker = result.timedOut ? null : /^__HARNESS_(TEST|RESULT)__ (\d+) ?(.*?)\r?$/.exec(line);
      if (!marker) return print(line + '\n');
      const index = Number(marker[2]);
      if (marker[1] === 'TEST') {
        printing = result.unfinished = index;
        limit(timeLimitOf(tests[index]));
        return;
      }
      result.finished.set(index, marker[3]);
      result.unfinished = null;
      clearTimeout(timer);
      if (index === tests.length - 1) {
        // Threads left behind by the solution can keep the program alive
        timer = setTimeout(() => kill(child), 1000);
      } else {
        limit(START_LIMIT_S);
      }
    };

    let rest = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      const lines = chunk.split('\n');
      lines[0] = rest.length < MAX_RESULT ? rest + lines[0] : rest;
      rest = lines.pop()!;
      lines.forEach(readLine);
      // A marker always starts its own line, so a very long one can be let go of in parts
      if (rest.length > MAX_OUTPUT && !rest.startsWith('__HARNESS_')) {
        print(rest);
        rest = '';
      }
    });
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      result.stderr = (result.stderr + chunk).slice(0, MAX_OUTPUT);
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (rest) readLine(rest);
      result.exitCode = code ?? 1;
      resolve(result);
    });
  });
}

/** What the solution printed, without the empty line that precedes each marker. */
const printed = (run: Attempt, index: number) => (run.output.get(index) ?? '').replace(/\r?\n$/, '');

function notFinished(test: TestCase, index: number, expected: string, actual: string, stdout = ''): HarnessResult {
  return {
    name: test.name, index, passed: false, expected, actual, stdout,
    mismatch_expected: expected, mismatch_actual: actual,
  };
}

function readResult(language: string, json: string, test: TestCase, index: number): HarnessResult {
  try {
    const raw = JSON.parse(json);
    if (raw.stdout?.length > MAX_OUTPUT) raw.stdout = raw.stdout.slice(0, MAX_OUTPUT) + '\n[output cut off]';
    return language === 'python' ? raw : evaluateResult(raw, test, index, language === 'go');
  } catch {
    if (json.length > MAX_RESULT - 100) return notFinished(test, index, 'a result', 'The test printed too much.');
    // A thread that still prints can end up in the middle of the line
    return notFinished(test, index, 'a result', 'The result was mixed up with other output. Does a thread keep printing?');
  }
}

/** Write the harness next to the solution in this folder, and run all tests. */
export async function runTests(
  language: string,
  className: string,
  tests: TestCase[],
  solution: string,
  cwd: string
): Promise<TestRun> {
  const start = Date.now();
  const file = `harness.${extensionOf(language)}`;
  await writeFile(path.join(cwd, file), generateHarness(language, className, tests, solution), 'utf-8');

  const failed = (reason: { stderr: string; timedOut: boolean; compileFailed?: boolean }, stdout = ''): TestRun => ({
    results: null, stdout, stderr: explainFailure(language, tests, reason),
    exitCode: 1, executionTime: Date.now() - start, timedOut: reason.timedOut,
  });

  const prepared = await prepare(language, file, cwd);
  if ('compileError' in prepared) {
    return failed({ stderr: prepared.compileError, timedOut: false, compileFailed: true });
  }

  const results: HarnessResult[] = [];
  let timeouts = 0;
  let stdout = '';
  let stderr = '';
  let exitCode = 0;

  while (results.length < tests.length) {
    const first = results.length;
    const run = await attempt(prepared.program, cwd, tests, first);
    if (first === 0) {
      stdout = printed(run, -1);
      if (run.finished.size === 0 && run.unfinished === null) return failed(run, stdout);
    }
    stderr = (stderr + run.stderr).slice(0, MAX_OUTPUT);
    exitCode = run.exitCode;

    for (let i = first; run.finished.has(i); i++) {
      const result = readResult(language, run.finished.get(i)!, tests[i], i);
      // Rust can't capture what a test prints
      if (language === 'rust') result.stdout = printed(run, i);
      results.push(result);
    }
    const next = results.length;
    if (next === tests.length) break;

    if (run.timedOut) {
      timeouts++;
      const seconds = timeLimitOf(tests[next]);
      results.push(notFinished(tests[next], next, `a result within ${seconds} seconds`,
        `Time limit exceeded: stopped after ${seconds} seconds. Look for an endless loop, a deadlock or slow code.`,
        printed(run, next)));
    } else {
      const reason = run.stderr.trim().split(/\r?\n/)[0] || `exit code ${run.exitCode}`;
      results.push(notFinished(tests[next], next, 'a result', `The program ended during this test: ${reason}`,
        printed(run, next)));
    }

    if (timeouts >= MAX_TIMEOUTS) {
      for (let i = results.length; i < tests.length; i++) {
        results.push(notFinished(tests[i], i, 'a result', `Not run, because ${timeouts} tests before it exceeded their time limit.`));
      }
    }
  }

  return { results, stdout, stderr, exitCode, executionTime: Date.now() - start, timedOut: timeouts > 0 };
}
