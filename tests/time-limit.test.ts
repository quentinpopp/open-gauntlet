import { describe, expect, test } from 'vitest';
import { timeLimitOf } from '@/lib/test-runner';
import { languages, levels, problems, runLevel, solutionOf } from './helpers';

const problem = problems.find((p) => p.id === 'transaction-processor')!;
const level = problem.levels[0];
const all = [...level.testCases.visible, ...level.testCases.hidden];
const uses = (name: string) => all.filter((t) => t.operations.some((op) => op[0] === name));
const others = all.filter((t) => !uses('transfer').includes(t));

/** Where the body of transfer starts, and statements that never return or end the program. */
const SABOTAGE: Record<string, { transfer: RegExp; hang: string; crash: string }> = {
  python: { transfer: /def transfer\(.*\n/, hang: '        while True: pass\n', crash: '        import os; os._exit(3)\n' },
  kotlin: { transfer: /fun transfer\([^{]*\{/, hang: 'while (true) {}', crash: 'kotlin.system.exitProcess(3)' },
  java: { transfer: /\btransfer\([^{;]*\{/, hang: 'if (true) while (true);', crash: 'System.exit(3);' },
  typescript: { transfer: /\btransfer\(.*\{\n/, hang: 'while (true);', crash: "require('fs').writeSync(2, 'boom'); process.exit(3);" },
  go: { transfer: /\) Transfer\(.*\{\n/, hang: 'for {}\n', crash: 'go func() { panic("boom") }(); select {}\n' },
  rust: { transfer: /fn transfer\([^{]*\{/, hang: 'loop {}', crash: 'std::process::exit(3);' },
};

function sabotaged(language: string, kind: 'hang' | 'crash'): string {
  // A checkout on Windows can have CRLF line ends
  const solution = solutionOf(problem, level, language).replaceAll('\r\n', '\n');
  const broken = solution.replace(SABOTAGE[language].transfer, (start) => start + SABOTAGE[language][kind]);
  expect(broken).not.toBe(solution);
  return broken;
}

describe.each(languages)('%s', (language) => {
  test.concurrent('a test that hangs is stopped, the others get their results', async () => {
    const tests = [others[0], uses('transfer')[0], ...others.slice(1)];
    const { results, timedOut } = await runLevel(language, problem.className, sabotaged(language, 'hang'), tests);
    expect(results!.map((r) => r.name)).toEqual(tests.map((t) => t.name));
    expect(results!.map((r) => r.passed)).toEqual(tests.map((_, i) => i !== 1));
    expect(results![1].actual).toContain('stopped after 5 seconds');
    expect(timedOut).toBe(true);
  });

  test.concurrent('a test that ends the program does not take the others with it', async () => {
    const tests = [others[0], uses('transfer')[0], ...others.slice(1), uses('transfer')[1]];
    const { results } = await runLevel(language, problem.className, sabotaged(language, 'crash'), tests);
    expect(results!.map((r) => r.passed)).toEqual(tests.map((_, i) => i !== 1 && i !== tests.length - 1));
    expect(results![1].actual).toContain('The program ended during this test');
  });
});

test('gives up when everything hangs', async () => {
  // The first start of Python on a fresh Windows machine can take many seconds
  await runLevel('python', problem.className, solutionOf(problem, level, 'python'), [others[0]]);
  const hanging = Array.from({ length: 8 }, () => uses('transfer')[0]);
  const { results, executionTime } = await runLevel('python', problem.className, sabotaged('python', 'hang'), hanging);
  expect(results!.map((r) => r.actual.split(/[:,]/)[0])).toEqual([
    ...Array(6).fill('Time limit exceeded'), ...Array(2).fill('Not run'),
  ]);
  expect(executionTime).toBeLessThan(40_000);
});

test('an endless loop that prints is stopped too, and its output kept short', async () => {
  const solution = sabotaged('typescript', 'hang').replace('while (true);', "while (true) require('fs').writeSync(1, 'x'.repeat(1000));");
  const { results } = await runLevel('typescript', problem.className, solution, [uses('transfer')[0], others[0]]);
  expect(results!.map((r) => r.passed)).toEqual([false, true]);
  expect(results![0].stdout!.length).toBeLessThanOrEqual(100_000);
});

test.each([[1, true], [20, false]])('a test that prints %i MB has its output cut', async (megabytes, passes) => {
  const printing = `for (let i = 0; i < ${megabytes * 1000}; i++) console.log('x'.repeat(1000));`;
  const { results } = await runLevel('typescript', problem.className, sabotaged('typescript', 'hang').replace('while (true);', printing),
    [uses('transfer')[0], others[0]]);
  expect(results!.map((r) => r.passed)).toEqual([passes, true]);
  expect(results![0].stdout!.length).toBeLessThan(101_000);
  if (!passes) expect(results![0].actual).toContain('printed too much');
});

test('load tests get more time than the limits they check themselves', () => {
  for (const { level: { testCases } } of levels) {
    for (const tc of [...testCases.visible, ...testCases.hidden]) {
      const own = Array.from((tc.code?.kotlin ?? '').matchAll(/assertFasterThan\(\w+, ([\d.]+)\)/g), (m) => Number(m[1]));
      expect(timeLimitOf(tc)).toBe(own.length ? 15 : 5);
      expect(own.reduce((a, b) => a + b, 0)).toBeLessThan(15);
    }
  }
});
