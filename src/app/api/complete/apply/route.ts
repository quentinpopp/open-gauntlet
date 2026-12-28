import { NextRequest, NextResponse } from 'next/server';
import { getKotlinLanguageServer } from '@/lib/kotlin-lsp';

/** POST /api/complete/apply — Text edits for a completion picked from /api/complete. */
export async function POST(request: NextRequest) {
  const { code, id } = (await request.json()) as { code: string; id: number };

  try {
    const server = await getKotlinLanguageServer();
    return NextResponse.json({ edits: server ? await server.apply(code, id) : [] });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Completion failed';
    return NextResponse.json({ edits: [], error: message }, { status: 500 });
  }
}
