import { describe, expect, test } from 'vitest';
import { failures, languages, levels, problems, solutionOf } from './helpers';

test('all problems load', () => {
  expect(problems.map((p) => p.id)).toEqual([
    'cloud-storage', 'event-store', 'in-memory-database', 'job-queue',
    'load-balancer', 'payroll-tracker', 'task-scheduler', 'transaction-processor',
  ]);
  expect(levels).toHaveLength(34);
});

describe.each(languages)('%s', (language) => {
  test.concurrent.each(levels)('reference solution passes: $name', async ({ problem, level }) => {
    const { visible, hidden } = level.testCases;
    const solution = solutionOf(problem, level, language);
    expect(await failures(language, problem.className, solution, [...visible, ...hidden])).toEqual([]);
  });

  // A runner that reports success for everything would pass the tests above
  test.each(problems)('starter code of $id fails', async (problem) => {
    const { visible } = problem.levels[0].testCases;
    expect(await failures(language, problem.className, problem.starterCode[language], visible)).not.toEqual([]);
  });
});
