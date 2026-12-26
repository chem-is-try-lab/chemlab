/**
 * Cloudflare Worker — Free-Tier "Class Code" Edge Gate for Luminous Chem Lab
 *
 * Environment Secrets / Variables to configure in Cloudflare Dashboard:
 *   - CLASS_CODE       (Secret)  e.g. "CHEM2027"  — changing it immediately revokes old passes
 *   - EDGE_SECRET      (Secret)  random 64-char hex string matching Mac mini EDGE_GATE_SECRET
 *   - COOKIE_SECRET    (Secret)  random 64-char hex string used to HMAC-sign pass cookies
 *   - ORIGIN_URL       (Var)     your tunnel URL, e.g. "https://your-mac.ts.net" (no trailing slash)
 *   - ALLOW_HK_ONLY    (Var)     "1" to block non-HK countries at Cloudflare's edge ("0" to allow all)
 */

const COOKIE_NAME = '__Host-chemgate';
const PASS_TTL_SEC = 30 * 24 * 3600;

async function hmacHex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function parseCookie(header, name) {
  if (!header) return '';
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return rest.join('=');
  }
  return '';
}

function gateHtml(errorMsg = '') {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover" />
  <meta name="theme-color" content="#267f68" />
  <title>Luminous Chem Lab · Class Access</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:20px;background:linear-gradient(160deg,#f3ecdd,#d9ece4);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#24303c}
    .card{width:min(380px,100%);background:rgba(255,252,245,.95);border:1px solid rgba(38,127,104,.22);border-radius:24px;padding:28px 24px;box-shadow:0 20px 50px rgba(24,40,35,.16);display:flex;flex-direction:column;gap:14px;text-align:center}
    .badge{align-self:center;padding:4px 12px;border-radius:999px;background:#d2efe4;color:#145c49;font-size:12px;font-weight:800}
    h1{margin:0;font-size:22px;line-height:1.25}
    p{margin:0;font-size:13.5px;color:#52616b;line-height:1.45}
    input{width:100%;height:50px;border-radius:14px;border:2px solid rgba(38,127,104,.35);padding:0 16px;font-size:17px;font-weight:700;text-align:center;letter-spacing:.08em;color:#24303c;background:#fff}
    input:focus{outline:none;border-color:#267f68}
    button{width:100%;height:50px;border:none;border-radius:14px;background:#267f68;color:#fff;font-size:16px;font-weight:800;cursor:pointer}
    button:active{transform:scale(.99)}
    .err{color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:8px 12px;font-size:13px;font-weight:700}
    .note{font-size:11.5px;color:#64748b}
  </style>
</head>
<body>
  <form class="card" method="POST" action="/__gate">
    <span class="badge">HKDSE Chemistry · Private Class</span>
    <h1>Luminous Chem Lab</h1>
    <p>Enter the Class Code from your teacher to open the lab. No email or registration needed.</p>
    ${errorMsg ? `<div class="err">${errorMsg}</div>` : ''}
    <input name="code" type="password" autocomplete="off" placeholder="Enter Class Code" required autofocus />
    <button type="submit">Enter Chem Lab</button>
    <p class="note">Protected at Cloudflare Edge · Access saved on this phone for 30 days.</p>
  </form>
</body>
</html>`;
}

export default {
  async fetch(request, env) {
    try {
      const missing = ['CLASS_CODE', 'COOKIE_SECRET', 'EDGE_SECRET', 'ORIGIN_URL'].filter(
        (k) => !env?.[k] || !String(env[k]).trim()
      );
      if (missing.length > 0) {
        return new Response(
          `Worker configuration incomplete: missing ${missing.join(', ')}. Add them in Cloudflare -> chemlab -> Settings -> Variables and Secrets (Runtime).`,
          { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
        );
      }

      let originUrl;
      try {
        originUrl = new URL(String(env.ORIGIN_URL).trim());
      } catch {
        return new Response(
          'Worker configuration error: ORIGIN_URL must be a full https:// URL (e.g. https://chemlab-backend.onrender.com).',
          { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
        );
      }

      // Optional Hong Kong-only geo-filter at Cloudflare's edge
      if (env.ALLOW_HK_ONLY === '1') {
        const country = request.cf?.country || '';
        if (country && country !== 'HK') {
          return new Response('Access restricted to Hong Kong classroom network.', { status: 403 });
        }
      }

      const url = new URL(request.url);
      const nowSec = Math.floor(Date.now() / 1000);
      const codeVersion = await hmacHex(String(env.COOKIE_SECRET), `ver:${String(env.CLASS_CODE)}`);

      // Handle Class Code submission (JSON API or HTML form)
      if (url.pathname === '/__gate' && request.method === 'POST') {
        const ct = request.headers.get('Content-Type') || '';
        let entered = '';
        if (ct.includes('application/json')) {
          const body = await request.json().catch(() => ({}));
          entered = String(body?.code || '').trim();
        } else {
          const form = await request.formData();
          entered = String(form.get('code') || '').trim();
        }
        if (!timingSafeEqualStr(entered, String(env.CLASS_CODE || '').trim())) {
          if (ct.includes('application/json')) {
            return new Response(
              JSON.stringify({ error: { code: 'INVALID_CLASS_CODE', message: 'Incorrect class code. Please ask your teacher and try again.' } }),
              { status: 401, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }
            );
          }
          return new Response(gateHtml('Incorrect class code. Please ask your teacher and try again.'), {
            status: 401,
            headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
          });
        }
        const exp = nowSec + PASS_TTL_SEC;
        const payload = `${exp}.${codeVersion.slice(0, 16)}`;
        const sig = await hmacHex(String(env.COOKIE_SECRET), payload);
        const cookieVal = `${COOKIE_NAME}=${payload}.${sig}; Path=/; Max-Age=${PASS_TTL_SEC}; HttpOnly; Secure; SameSite=Lax`;
        if (ct.includes('application/json')) {
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Set-Cookie': cookieVal,
              'Cache-Control': 'no-store'
            }
          });
        }
        return new Response(null, {
          status: 302,
          headers: {
            Location: '/',
            'Set-Cookie': cookieVal,
            'Cache-Control': 'no-store'
          }
        });
      }

      // Verify signed pass cookie before forwarding ANY API packet to origin
      const token = parseCookie(request.headers.get('Cookie'), COOKIE_NAME);
      let passed = false;
      if (token) {
        const parts = token.split('.');
        if (parts.length === 3) {
          const [expStr, verTag, sig] = parts;
          const exp = Number(expStr);
          if (Number.isInteger(exp) && exp > nowSec && timingSafeEqualStr(verTag, codeVersion.slice(0, 16))) {
            const expectedSig = await hmacHex(String(env.COOKIE_SECRET), `${expStr}.${verTag}`);
            passed = timingSafeEqualStr(sig, expectedSig);
          }
        }
      }

      if (url.pathname === '/__gate-status' && request.method === 'GET') {
        return new Response(JSON.stringify({ passed }), {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
        });
      }

      const isPublicIntroAsset =
        request.method === 'GET' &&
        (url.pathname === '/' ||
          url.pathname === '/index.html' ||
          url.pathname === '/manifest.json' ||
          url.pathname.startsWith('/assets/'));

      if (!passed && !isPublicIntroAsset) {
        if (url.pathname.startsWith('/api/')) {
          return new Response(
            JSON.stringify({ error: { code: 'CLASS_CODE_REQUIRED', message: 'Enter Class Code to continue.' } }),
            { status: 401, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }
          );
        }
        return new Response(gateHtml(), {
          status: 401,
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
        });
      }

      // Forward approved request to cloud origin with secret X-Edge-Secret header
      const targetUrl = new URL(url.pathname + url.search, originUrl);
      const headers = new Headers(request.headers);
      headers.set('X-Edge-Secret', String(env.EDGE_SECRET).trim());
      headers.set('X-Forwarded-Proto', 'https');
      headers.set('X-Forwarded-Host', url.host);

      const isCacheableStatic =
        request.method === 'GET' &&
        (url.pathname.startsWith('/assets/models/') ||
          url.pathname.startsWith('/assets/thumbnails/') ||
          url.pathname.startsWith('/assets/previews/') ||
          url.pathname.startsWith('/assets/mcq-figures/') ||
          url.pathname.startsWith('/assets/index-'));

      const fetchOpts = {
        method: request.method,
        headers,
        body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
        redirect: 'manual'
      };
      if (isCacheableStatic) {
        fetchOpts.cf = { cacheEverything: true, cacheTtl: 86400 };
      }

      let proxied;
      try {
        proxied = await fetch(targetUrl.toString(), fetchOpts);
      } catch {
        proxied = null;
      }

      if (!proxied || [502, 503, 504].includes(proxied.status)) {
        const status = proxied?.status || 503;
        if (url.pathname.startsWith('/api/')) {
          return new Response(
            JSON.stringify({ error: { code: 'ORIGIN_WAKING', status, retryAfter: 5 } }),
            { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }
          );
        }
        return new Response(
          `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="5"><title>ChemLab Waking Up</title><style>body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#f3ecdd;font-family:system-ui,sans-serif;color:#24303c;padding:24px;text-align:center}.box{max-width:380px;background:#fffcf5;padding:24px;border-radius:20px;border:1px solid rgba(38,127,104,.22);box-shadow:0 14px 36px rgba(0,0,0,.08)}</style></head><body><div class="box"><h2>Luminous Chem Lab is waking up…</h2><p>The cloud server is starting up. This page will automatically refresh in 5 seconds.</p></div></body></html>`,
          { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '5' } }
        );
      }

      return new Response(proxied.body, {
        status: proxied.status,
        statusText: proxied.statusText,
        headers: proxied.headers
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: { code: 'ORIGIN_WAKING', message: err?.message || 'Unexpected error' } }), {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
    }
  },

  async scheduled(_controller, env, ctx) {
    if (!env?.ORIGIN_URL || !env?.EDGE_SECRET) return;
    const ping = async () => {
      try {
        const healthUrl = new URL('/api/health', String(env.ORIGIN_URL).trim()).toString();
        await fetch(healthUrl, {
          method: 'GET',
          headers: {
            'X-Edge-Secret': String(env.EDGE_SECRET).trim(),
            'User-Agent': 'ChemLab-KeepAlive/1.0'
          }
        });
      } catch {
        // Swallow transient wake-up network errors inside cron
      }
    };
    ctx.waitUntil(ping());
  }
};
