import { NextRequest, NextResponse } from 'next/server';
import { getProblemById, getSolutionCode } from '@/lib/problems';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const level = parseInt(request.nextUrl.searchParams.get('level') || '1');

  const language = request.nextUrl.searchParams.get('language') || 'python';

  const problem = getProblemById(id);
  if (!problem) {
    return NextResponse.json({ error: 'Problem not found' }, { status: 404 });
  }
  if (isNaN(level) || level < 1 || level > problem.levels.length) {
    return NextResponse.json({ error: 'Invalid level' }, { status: 400 });
  }

  const code = getSolutionCode(id, level, language);
  if (code === null) {
    return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
  }

  return NextResponse.json({ code });
}
