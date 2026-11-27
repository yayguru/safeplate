import qrcode from 'qrcode-generator';
import { handleApi, makeCtx, type Env } from './api';
import { ASSETS } from './assets.gen';

const SECURITY_HEADERS: Record<string, string> = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'content-security-policy': [
    "default-src 'self'",
    "script-src 'self' https://sdk.minepi.com",
    "connect-src 'self' https://*.minepi.com",
    "frame-src https://*.minepi.com",
    "img-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "frame-ancestors https://*.minepi.com https://*.pinet.com 'self'",
  ].join('; '),
};

const SPA = /^\/($|r\/|k\/|owner|passport|about)/;

function asset(path: string): Response | null {
  const a = ASSETS[path];
  if (!a) return null;
  const body = a.b64 ? Uint8Array.from(atob(a.body), (ch) => ch.charCodeAt(0)) : a.body;
  return new Response(body, { headers: { 'content-type': a.type, 'cache-control': path.endsWith('.html') ? 'no-cache' : 'public, max-age=300', ...SECURITY_HEADERS } });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) return handleApi(req, makeCtx(env));
    const qr = url.pathname.match(/^\/qr\/([a-z0-9-]+)\/(\d{1,3})\.svg$/);
    if (qr) {
      const target = `${url.origin}/r/${qr[1]}?t=${qr[2]}`;
      const q = qrcode(0, 'M');
      q.addData(target);
      q.make();
      return new Response(q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }), {
        headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' },
      });
    }
    if (url.pathname === '/health') return Response.json({ ok: true, mode: env.PI_MODE === 'live' && env.PI_API_KEY ? 'live' : 'mock' });
    if (url.pathname === '/favicon.ico') return asset('/logo.svg')!;
    if (url.pathname === '/privacy') return asset('/privacy.html')!;
    if (url.pathname === '/terms') return asset('/terms.html')!;
    if (url.pathname === '/validation-key.txt' && (env as any).PI_VALIDATION_KEY) return new Response((env as any).PI_VALIDATION_KEY);
    return asset(url.pathname) ?? (SPA.test(url.pathname) ? asset('/index.html')! : new Response('Not found', { status: 404 }));
  },
};
