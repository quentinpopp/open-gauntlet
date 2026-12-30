import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execute, type ExecuteResult } from '@/lib/executor';
import { extensionOf, LANGUAGES } from '@/lib/languages';
import { getSolutionCode, loadAllProblems } from '@/lib/problems';
import { runTests, type TestRun } from '@/lib/test-runner';
import type { Problem, ProblemLevel, TestCase } from '@/types';

/**
 * The languages to test, from TEST_LANGUAGES (such as "kotlin,go" or "all").
 * Without it, those that need nothing but Node and Python.
 */
const requested = process.env.TEST_LANGUAGES || 'python,typescript';
export const languages =
  requested === 'all' ? Object.keys(LANGUAGES).filter((l) => l !== 'javascript') : requested.split(',');

for (const language of languages) extensionOf(language); // throws for a typo

export const problems = loadAllProblems();

export const levels = problems.flatMap((problem) =>
  problem.levels.map((level) => ({ problem, level, name: `${problem.id} level ${level.level}` }))
);

export function solutionOf(problem: Problem, level: ProblemLevel, language: string): string {
  const code = getSolutionCode(problem.id, level.level, language);
  if (code === null) throw new Error(`${problem.id} level ${level.level} has no ${language} solution`);
  return code;
}

async function inFolder<T>(language: string, solution: string, work: (dir: string, extension: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'open-gauntlet-test-'));
  try {
    const extension = extensionOf(language);
    await writeFile(path.join(dir, `solution.${extension}`), solution);
    return await work(dir, extension);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

/** Run a custom test next to the solution, as the API route does. */
export function runCustom(language: string, solution: string, source: string): Promise<ExecuteResult> {
  return inFolder(language, solution, async (dir, extension) => {
    await writeFile(path.join(dir, `custom_test.${extension}`), source);
    return execute(language, `custom_test.${extension}`, dir);
  });
}

export function runLevel(language: string, className: string, solution: string, tests: TestCase[]): Promise<TestRun> {
  return inFolder(language, solution, (dir) => runTests(language, className, tests, solution, dir));
}

/** The names of the tests that fail, with the reason. */
export async function failures(
  language: string,
  className: string,
  solution: string,
  tests: TestCase[]
): Promise<string[]> {
  const { results, stderr } = await runLevel(language, className, solution, tests);
  if (!results) return [stderr];
  if (results.length !== tests.length) return [`${results.length} results for ${tests.length} tests`];
  return results
    .filter((r) => !r.passed)
    .map((r) => `${r.name}: expected ${r.mismatch_expected}, got ${r.mismatch_actual}`);
}
