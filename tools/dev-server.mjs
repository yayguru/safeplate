// Local server: runs the real Worker code on Node with a sqlite-backed D1.
// Usage: PORT=8787 node --import tsx tools/dev-server.mjs
import { createServer } from 'node:http';
import { execSync } from 'node:child_process';
execSync('node tools/gen-assets.mjs', { stdio: 'inherit' });
const { makeD1 } = await import('../test/d1-shim.ts');
const worker = (await import('../worker/src/index.ts')).default;
const env = { DB: makeD1(process.env.DB_FILE || ':memory:'), PI_MODE: process.env.PI_MODE || 'mock', PI_API_KEY: process.env.PI_API_KEY, PI_SANDBOX: '1' };
const port = Number(process.env.PORT || 8787);
createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const r = await worker.fetch(new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, () => console.log(`SafePlate dev on http://localhost:${port} (mode ${env.PI_MODE})`));
