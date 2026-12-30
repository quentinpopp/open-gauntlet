import { describe, expect, test } from 'vitest';
import { localizeProblem } from '@/lib/problems';
import { customTemplateFor, customTestFor } from '@/lib/test-code';
import { languages, levels, problems, runCustom, solutionOf } from './helpers';

const visibleTests = levels.flatMap(({ problem, level, name }) =>
  level.testCases.visible.map((testCase) => ({ problem, level, testCase, name: `${name}: ${testCase.name}` }))
);

/** A printed result and an expected JSON value, reduced to what all languages print alike. */
function comparable(text: string): string {
  return text
    .replace(/(\d)\.0\b/g, '$1')
    .replace(/\b(Some|Str|Int|Float|Bool|Map|List)\(/g, '(')
    .replace(/\b(null|None|nil|undefined|Null|kotlin\.Unit)\b/g, 'null')
    .replace(/\b(True|False)\b/g, (word) => word.toLowerCase())
    .replace(/[\s"'()[\]{}:=,]/g, '');
}

describe.each(languages)('%s', (language) => {
  test.concurrent.each(visibleTests)('copied test runs: $name', async ({ problem, level, testCase }) => {
    const solution = solutionOf(problem, level, language);
    const source = customTestFor(testCase, problem.className, language, solution);
    const result = await runCustom(language, solution, source);
    expect(result.exitCode, `${source}\n${result.stderr}`).toBe(0);
    if (testCase.code) {
      expect(result.stdout.trim().split('\n').at(-1)).toBe('passed');
      return;
    }
    // One line per printed result, in the order of the "expected" comments
    const expected = Array.from(source.matchAll(/(?:\/\/|#) expected: (.*)$/gm), (m) => m[1]);
    expect(expected.length).toBeGreaterThan(0);
    const printed = result.stdout.replace(/\r/g, '').trim();
    // Maps print in any order and objects over several lines: compare those by their characters
    const sorted = (text: string) => comparable(text).split('').sort().join('');
    expect(sorted(printed), `${source}\n${printed}`).toBe(sorted(expected.join('\n')));
  });

  test('a copied test that fails says so', async () => {
    const { problem, level, testCase } = visibleTests.find((t) => t.testCase.code?.[language]?.includes('"s1"'))!;
    const wrong = { ...testCase, code: { [language]: testCase.code![language].replace(/(assert\w*!?\(.*?)"s1"/i, '$1"other"') } };
    const solution = solutionOf(problem, level, language);
    const result = await runCustom(language, solution, customTestFor(wrong, problem.className, language, solution));
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain('other');
  });

  test('a copied test for an error fails for code that is not implemented', async () => {
    const { problem, testCase } = visibleTests.find((t) => /assert_?raises/i.test(t.testCase.code?.[language] ?? ''))!;
    // Only the call that must raise, or something else could fail first
    const [create] = testCase.code![language].split('\n');
    const raises = testCase.code![language].split('\n').filter((line, i, all) => /assert_?raises/i.test(line) || /assertRaises\(RuntimeError\)/.test(all[i - 1] ?? ''));
    const only = { ...testCase, code: { [language]: [create, ...raises].join('\n') } };
    const crash = { python: 'raise TypeError()', typescript: 'throw new TypeError()' }[language];
    const starter = problem.starterCode[language];
    const solution = crash ? starter.replace(/raise NotImplementedError.*|\bpass\b|throw new Error\(.*\);/g, crash) : starter;
    const result = await runCustom(language, solution, customTestFor(only, problem.className, language, solution));
    expect(result.stdout).not.toContain('passed');
    expect(result.exitCode).not.toBe(0);
  });

  test.concurrent.each(problems)('template runs: $id', async (problem) => {
    const template = customTemplateFor(problem.className, language);
    const result = await runCustom(language, solutionOf(problem, problem.levels[0], language), template);
    expect(result.exitCode, result.stderr).toBe(0);
  });
});

describe('copied tests and the rest of the solution', () => {
  const { problem, level, testCase } = visibleTests.find((t) => t.problem.id === 'transaction-processor')!;
  const others: Record<string, string> = {
    kotlin: 'class Account { fun getBalance(x: Int) {} }',
    java: 'class Account { void getBalance(int x) {} }',
    typescript: 'class Account { getBalance(x: number): void {} }',
    go: 'type Account struct{}\nfunc (a *Account) GetBalance(x int) {}\nfunc show(x int) {}',
    rust: 'struct Other;\nimpl Other { fn get_balance(&self, x: i64) { } }',
  };

  test.each(languages.filter((l) => others[l]))('a helper with the same method name changes nothing: %s', async (language) => {
    const plain = solutionOf(problem, level, language);
    const solution = plain + '\n' + others[language].replace(/\bAccount\b/g, 'Other');
    const source = customTestFor(testCase, problem.className, language, solution);
    expect(source.match(/expected: /g)).toEqual(customTestFor(testCase, problem.className, language, plain).match(/expected: /g));
    const result = await runCustom(language, solution, source);
    expect(result.exitCode, `${source}\n${result.stderr}`).toBe(0);
  });

  test('the order of keys does not matter in TypeScript', async () => {
    const compare = { ...testCase, code: { typescript: 'assertEquals({ a: 1, b: [{ c: 1, d: 2 }] }, new Map<string, unknown>([["b", [{ d: 2, c: 1 }]], ["a", 1]]));' } };
    const solution = solutionOf(problem, level, 'typescript');
    const result = await runCustom('typescript', solution, customTestFor(compare, problem.className, 'typescript', solution));
    expect(result.stderr).toBe('');
    expect(result.stdout.trim()).toBe('passed');
  });
});

// The variable that the examples in the level descriptions use
const EXAMPLE_VARIABLE: Record<string, string> = {
  'cloud-storage': 'storage',
  'event-store': 'store',
  'in-memory-database': 'db',
  'job-queue': 'queue',
  'payroll-tracker': 'tracker',
  'transaction-processor': 'proc',
};

const localizedLevels = problems.filter((p) => EXAMPLE_VARIABLE[p.id]).flatMap((problem) => {
  const localized = localizeProblem(problem);
  return localized.levels.map((level) => ({ problem: localized, level, name: `${problem.id} level ${level.level}` }));
});

describe.each(languages)('%s', (language) => {
  test.concurrent.each(localizedLevels)('examples in the description run: $name', async ({ problem, level }) => {
    const variable = EXAMPLE_VARIABLE[problem.id];
    const description = level.localized![language]?.description ?? level.description;
    const blocks = Array.from(description.replace(/\r/g, '').matchAll(/^```\w*\n([\s\S]*?)^```/gm), (m) => m[1])
      .filter((block) => block.includes(`${variable}.`));
    // The second example of this level goes on with the accounts of the first
    if (problem.id === 'transaction-processor' && level.level === 3) {
      blocks[1] = [...blocks[0].split('\n').slice(0, 2), blocks[1]].join('\n');
    }
    for (const block of blocks) {
      const template = customTemplateFor(problem.className, language);
      const lines = template.split('\n');
      const at = lines.findIndex((line) => /\bstore :?= /.test(line));
      const creates = new RegExp(`\\b${variable} :?= `).test(block);
      const create = creates ? [] : [lines[at].replace(/\bstore\b/, variable)];
      const source = [...lines.slice(0, at), ...create, block, ...lines.slice(at + 2)]
        .join('\n')
        .replace('import "fmt"\n', '')
        .replace(/^class CustomTest/m, 'import java.util.*;\n\n$&');
      const result = await runCustom(language, solutionOf(problem, level, language), source);
      expect(result.exitCode, `${source}\n${result.stderr}`).toBe(0);
    }
  });
});
