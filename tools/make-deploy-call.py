"""Writes release/deploy-call.js: a Cloudflare API script (for the Cloudflare MCP `execute` tool)
that uploads release/worker.js with the D1 binding. No secrets inside. Run `npm run bundle` first.
PI_MODE stays 'mock' until a Pi Server API Key is set as a Worker secret."""
import json, sys
mode = sys.argv[1] if len(sys.argv) > 1 else 'mock'
code = open('release/worker.js').read()
open('release/deploy-call.js', 'w').write("""async () => {
  const code = %s;
  const db = (await cloudflare.request({ method: 'GET', path: `/accounts/${accountId}/d1/database`, query: { name: 'safeplate' } })).result.find((d) => d.name === 'safeplate');
  const metadata = { main_module: 'worker.js', compatibility_date: '2026-11-20', keep_bindings: ['secret_text'],
    bindings: [ { type: 'd1', name: 'DB', id: db.uuid }, { type: 'plain_text', name: 'PI_MODE', text: %s }, { type: 'plain_text', name: 'PI_SANDBOX', text: '1' } ] };
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');
  const up = await cloudflare.request({ method: 'PUT', path: `/accounts/${accountId}/workers/scripts/safeplate`, body: form });
  await cloudflare.request({ method: 'POST', path: `/accounts/${accountId}/workers/scripts/safeplate/subdomain`, body: { enabled: true, previews_enabled: false } });
  return { etag: up.result && up.result.etag, size: code.length };
}""" % (json.dumps(code), json.dumps(mode)))
print('release/deploy-call.js written, mode', mode)
