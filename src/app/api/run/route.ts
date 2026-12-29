import { NextRequest, NextResponse } from 'next/server';
import type { TestResult } from '@/types';
import { execute } from '@/lib/executor';
import { extensionOf } from '@/lib/languages';
import { getRun, saveCode, writeHarness, getRunDir, withRunLock } from '@/lib/runs';
import { getProblemById } from '@/lib/problems';
import { explainFailure, generateHarness, parseHarnessOutput, userOutput } from '@/lib/harness';

/**
 * POST /api/run — Run visible tests only (no hidden tests, no submission record).
 * This is the "Run Code" button — lets users iterate before submitting.
 */
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { runId, code, level } = body as { runId: string; code: string; level?: number };

  if (!runId || !code) {
    return NextResponse.json(
      { error: 'Missing required fields: runId, code' },
      { status: 400 }
    );
  }

  const run = await getRun(runId);
  if (!run) {
    return NextResponse.json({ error: 'Run not found' }, { status: 404 });
  }

  const problem = getProblemById(run.problemId);
  if (!problem) {
    return NextResponse.json({ error: 'Problem not found' }, { status: 404 });
  }

  const currentLevel = level || run.currentLevel || 1;
  const levelData = problem.levels.find((l) => l.level === currentLevel);
  if (!levelData) {
    return NextResponse.json({ error: 'Level not found' }, { status: 404 });
  }

  // Run this level's visible tests only (matches real CodeSignal ICF behavior)
  const visibleTests = levelData.testCases.visible;

  try {
    const result = await withRunLock(runId, async () => {
      // Write code to disk
      await saveCode(runId, code, run.language);

      const harnessContent = generateHarness(run.language, problem.className, visibleTests, code);
      await writeHarness(runId, harnessContent, run.language);

      const ext = extensionOf(run.language);
      return execute(run.language, `harness.${ext}`, getRunDir(runId));
    });

    // Extract user stdout (before harness marker)
    const userStdout = userOutput(result.stdout);

    const harnessResults = parseHarnessOutput(result.stdout, run.language, visibleTests);

    if (!harnessResults) {
      return NextResponse.json({
        stdout: userStdout,
        stderr: explainFailure(run.language, visibleTests, result),
        exitCode: result.exitCode,
        executionTime: result.executionTime,
        timedOut: result.timedOut,
        results: null,
      });
    }

    // Map results (all visible, no hidden masking needed)
    const results: TestResult[] = harnessResults.map((r) => ({
      name: r.name,
      passed: r.passed,
      expected: r.expected,
      actual: r.actual,
      hidden: false,
      mismatchIndex: r.mismatch_index,
      mismatchExpected: r.mismatch_expected,
      mismatchActual: r.mismatch_actual,
      mismatchOperation: r.mismatch_operation,
      stdout: r.stdout,
    }));

    return NextResponse.json({
      stdout: userStdout,
      stderr: result.stderr,
      exitCode: result.exitCode,
      executionTime: result.executionTime,
      timedOut: result.timedOut,
      results,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Execution failed';
    return NextResponse.json(
      { error: message, stdout: '', stderr: message, exitCode: 1, executionTime: 0, timedOut: false, results: null },
      { status: 500 }
    );
  }
}
