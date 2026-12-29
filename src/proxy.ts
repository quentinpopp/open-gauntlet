import { NextRequest, NextResponse } from 'next/server';

/**
 * The API compiles and runs whatever it receives, so only the app itself may call
 * it. The server listens on 127.0.0.1, but a web page in the same browser can
 * still reach it: with a cross-site request, or by pointing its own domain at
 * 127.0.0.1 (DNS rebinding).
 */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function hostOf(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

export function proxy(request: NextRequest) {
  const host = hostOf(`http://${request.headers.get('host') ?? ''}`);
  // Browsers send Origin with cross-site requests and with every POST
  const origin = request.headers.get('origin');
  const allowed =
    host !== null &&
    LOCAL_HOSTS.has(host.hostname) &&
    (origin === null || hostOf(origin)?.host === host.host);
  return allowed ? NextResponse.next() : NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}

export const config = {
  matcher: '/api/:path*',
};
