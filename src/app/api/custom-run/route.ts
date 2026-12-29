import { NextRequest, NextResponse } from 'next/server';
import { execute } from '@/lib/executor';
import { extensionOf } from '@/lib/languages';
import { getRun, saveCode, getRunDir } from '@/lib/runs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * POST /api/custom-run — Run custom test code against the user's solution.
 * Writes the user's solution file, then runs a custom test file
 * that uses it. Returns raw stdout/stderr.
 */
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { runId, code, testCode } = body as { runId: string; code: string; testCode: string };

  if (!runId || !code || !testCode) {
    return NextResponse.json(
      { error: 'Missing required fields: runId, code, testCode' },
      { status: 400 }
    );
  }

  const run = await getRun(runId);
  if (!run) {
    return NextResponse.json({ error: 'Run not found' }, { status: 404 });
  }

  try {
    // Write solution code
    await saveCode(runId, code, run.language);

    // Write custom test file
    const runDir = getRunDir(runId);
    const testFile = `custom_test.${extensionOf(run.language)}`;
    await writeFile(path.join(runDir, testFile), testCode, 'utf-8');

    // Execute custom test
    const result = await execute(run.language, testFile, runDir);

    return NextResponse.json({
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exitCode,
      executionTime: result.executionTime,
      timedOut: result.timedOut,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Execution failed';
    return NextResponse.json(
      { error: message, stdout: '', stderr: message, exitCode: 1, executionTime: 0, timedOut: false },
      { status: 500 }
    );
  }
}
