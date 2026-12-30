import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execute, type ExecuteResult } from '@/lib/executor';
import { explainFailure, generateHarness, parseHarnessOutput } from '@/lib/harness';
import { extensionOf, LANGUAGES } from '@/lib/languages';
import { getSolutionCode, loadAllProblems } from '@/lib/problems';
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

/** Run this entry file (harness or custom_test) next to the solution, as the API routes do. */
export async function run(
  language: string,
  solution: string,
  entry: 'harness' | 'custom_test',
  source: string
): Promise<ExecuteResult> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'open-gauntlet-test-'));
  try {
    const extension = extensionOf(language);
    await writeFile(path.join(dir, `solution.${extension}`), solution);
    await writeFile(path.join(dir, `${entry}.${extension}`), source);
    return await execute(language, `${entry}.${extension}`, dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

/** The names of the tests that fail, with the reason. */
export async function failures(
  language: string,
  className: string,
  solution: string,
  tests: TestCase[]
): Promise<string[]> {
  const result = await run(language, solution, 'harness', generateHarness(language, className, tests, solution));
  const results = parseHarnessOutput(result.stdout, language, tests);
  if (!results) return [explainFailure(language, tests, result)];
  if (results.length !== tests.length) return [`${results.length} results for ${tests.length} tests`];
  return results
    .filter((r) => !r.passed)
    .map((r) => `${r.name}: expected ${r.mismatch_expected}, got ${r.mismatch_actual}`);
}
