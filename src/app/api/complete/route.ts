import { NextRequest, NextResponse } from 'next/server';
import { getKotlinLanguageServer } from '@/lib/kotlin-lsp';
import { getCompletionServer } from '@/lib/lsp';

/**
 * POST /api/complete — completions at a cursor position (0-based).
 * Without code it only warms up the language server.
 */
export async function POST(request: NextRequest) {
  const { language = 'kotlin', code, line, character } = (await request.json()) as {
    language?: string;
    code?: string;
    line?: number;
    character?: number;
  };

  try {
    const server = language === 'kotlin' ? await getKotlinLanguageServer() : await getCompletionServer(language);
    if (!server || code === undefined || line === undefined || character === undefined) {
      return NextResponse.json({ items: [] });
    }
    return NextResponse.json({ items: await server.complete(code, { line, character }) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Completion failed';
    return NextResponse.json({ items: [], error: message }, { status: 500 });
  }
}
