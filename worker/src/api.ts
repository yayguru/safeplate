import { DB } from './db';
import { ALLERGENS, DIETS, cleanAllergens, cleanDiets, evaluate, kitchenNote, type Passport } from './allergens';
import { shareBase, tipFor, toMilli, toPi, totals, type SplitMode } from './money';
import { LivePlatform, MockPlatform, rand, type PaymentDTO, type PiPlatform } from './pi';
import { seedDemo } from './seed';

export interface Env {
  DB: any;
  PI_MODE?: string;      // 'live' | 'mock'
  PI_API_KEY?: string;   // secret, live mode only
  PI_SANDBOX?: string;   // '1' => Pi.init({sandbox:true})
  APP_ORIGIN?: string;
}

export interface Ctx {
  db: DB;
  pi: PiPlatform;
  env: Env;
  now: () => number;
}

export function makeCtx(env: Env, overrides: Partial<Ctx> = {}): Ctx {
  const db = overrides.db ?? new DB(env.DB);
  const live = env.PI_MODE === 'live' && !!env.PI_API_KEY;
  const pi = overrides.pi ?? (live ? new LivePlatform(env.PI_API_KEY!) : new MockPlatform(db));
  return { db, pi, env, now: overrides.now ?? Date.now };
}

class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});
const bad = (msg: string) => new HttpError(400, msg);

async function body<T = any>(req: Request): Promise<T> {
  try { return (await req.json()) as T; } catch { throw bad('invalid json'); }
}

interface Session { uid: string; username: string }

async function session(req: Request, c: Ctx): Promise<Session | null> {
  const h = req.headers.get('authorization') ?? '';
  const m = /^Bearer (sp_[a-z0-9]{32})$/.exec(h);
  if (!m) return null;
  const row = await c.db.first<any>(
    'SELECT s.uid, u.username, s.expires_at FROM sessions s JOIN users u ON u.uid=s.uid WHERE s.token=?', m[1]);
  if (!row || row.expires_at < c.now()) return null;
  return { uid: row.uid, username: row.username };
}
async function must(req: Request, c: Ctx): Promise<Session> {
  const s = await session(req, c);
  if (!s) throw new HttpError(401, 'sign in with Pi first');
  return s;
}

async function passportOf(c: Ctx, uid: string): Promise<Passport & { share_with_kitchen: boolean }> {
  const p = await c.db.first<any>('SELECT * FROM passports WHERE uid=?', uid);
  if (!p) return { avoid: [], diets: [], share_with_kitchen: true };
  return { avoid: JSON.parse(p.avoid), diets: JSON.parse(p.diets), share_with_kitchen: !!p.share_with_kitchen };
}

async function restaurantBySlug(c: Ctx, slug: string) {
  const r = await c.db.first<any>('SELECT * FROM restaurants WHERE slug=?', slug);
  if (!r) throw new HttpError(404, 'restaurant not found');
  return r;
}

function dishOut(d: any) {
  return {
    id: d.id, section: d.section, name: JSON.parse(d.name), description: JSON.parse(d.description),
    price: toPi(d.price_milli), allergens: JSON.parse(d.allergens), traces: JSON.parse(d.traces),
    tags: JSON.parse(d.tags), available: !!d.available,
  };
}

async function openBill(c: Ctx, restaurantId: string, table: number, create: boolean) {
  const b = await c.db.first<any>(
    "SELECT * FROM bills WHERE restaurant_id=? AND table_no=? AND status='open' ORDER BY created_at DESC LIMIT 1",
    restaurantId, table);
  if (b || !create) return b;
  const id = `b_${rand(12)}`;
  await c.db.run('INSERT INTO bills(id,restaurant_id,table_no,status,created_at) VALUES(?,?,?,?,?)',
    id, restaurantId, table, 'open', c.now());
  return c.db.first<any>('SELECT * FROM bills WHERE id=?', id);
}

async function billState(c: Ctx, bill: any, me?: Session) {
  if (!bill) return { bill: null, basket: [], rounds: [], shares: [], totals: { total: 0, paid: 0, pending: 0, outstanding: 0 } };
  const items = await c.db.all<any>(
    `SELECT i.*, d.name AS dish_name, u.username FROM bill_items i
     JOIN dishes d ON d.id=i.dish_id LEFT JOIN users u ON u.uid=i.added_by
     WHERE i.bill_id=? ORDER BY i.created_at`, bill.id);
  const rounds = await c.db.all<any>('SELECT * FROM rounds WHERE bill_id=? ORDER BY round_no', bill.id);
  const shares = await c.db.all<any>(
    'SELECT s.*, u.username FROM shares s LEFT JOIN users u ON u.uid=s.uid WHERE s.bill_id=? ORDER BY s.created_at', bill.id);
  const item = (i: any) => ({ id: i.id, dishId: i.dish_id, name: JSON.parse(i.dish_name), qty: i.qty,
    price: toPi(i.price_milli), by: i.username ?? 'guest', mine: !!me && i.added_by === me.uid });
  return {
    bill: { id: bill.id, table: bill.table_no, status: bill.status },
    basket: items.filter((i) => !i.round_id).map(item),
    rounds: rounds.map((r) => ({ id: r.id, no: r.round_no, status: r.status,
      items: items.filter((i) => i.round_id === r.id).map(item) })),
    shares: shares.filter((s) => s.status !== 'cancelled' && s.status !== 'open').map((s) => ({
      id: s.id, by: s.username, amount: toPi(s.base_milli + s.tip_milli), base: toPi(s.base_milli),
      tip: toPi(s.tip_milli), status: s.status, txid: s.txid, mine: !!me && s.uid === me.uid })),
    totals: Object.fromEntries(Object.entries(totals(items.filter((i) => i.round_id), shares)).map(([k, v]) => [k, toPi(v)])),
  };
}

function isOwner(r: any, s: Session | null, c: Ctx): boolean {
  if (r.demo && c.pi.mode === 'mock') return true; // public demo kitchen
  return !!s && s.uid === r.owner_uid;
}

function slugify(name: string): string {
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'venue';
  return base.startsWith('pi-') || base === 'pi' ? `venue-${base}` : base;
}

// ---------- payments ----------

async function validateForApproval(c: Ctx, s: Session, p: PaymentDTO) {
  if (p.user_uid !== s.uid) throw new HttpError(403, 'payment belongs to another user');
  if (p.status.cancelled || p.status.user_cancelled) throw bad('payment cancelled');
  if (p.direction && p.direction !== 'user_to_app') throw bad('wrong direction');
  const shareId = typeof p.metadata?.shareId === 'string' ? p.metadata.shareId : '';
  const share = await c.db.first<any>('SELECT * FROM shares WHERE id=?', shareId);
  if (!share || share.uid !== s.uid) throw bad('unknown share');
  if (share.payment_id && share.payment_id !== p.identifier) throw new HttpError(409, 'share already has a payment');
  if (toMilli(p.amount) !== share.base_milli + share.tip_milli) throw bad('amount does not match the bill');
  const bill = await c.db.first<any>('SELECT * FROM bills WHERE id=?', share.bill_id);
  if (!bill || bill.status !== 'open') throw new HttpError(409, 'bill closed');
  return { share, bill };
}

async function settleBill(c: Ctx, billId: string) {
  const items = await c.db.all<any>('SELECT * FROM bill_items WHERE bill_id=?', billId);
  const shares = await c.db.all<any>('SELECT * FROM shares WHERE bill_id=?', billId);
  const t = totals(items, shares);
  const unsent = items.some((i) => !i.round_id);
  if (t.total > 0 && t.outstanding === 0 && t.pending === 0 && !unsent) {
    await c.db.run("UPDATE bills SET status='closed', closed_at=? WHERE id=?", c.now(), billId);
    return true;
  }
  return false;
}

async function completeShare(c: Ctx, share: any, paymentId: string, txid: string) {
  if (share.status === 'paid') return { ok: true, already: true };
  await c.pi.complete(paymentId, txid);
  await c.db.run("UPDATE shares SET status='paid', txid=?, paid_at=? WHERE id=?", txid, c.now(), share.id);
  const closed = await settleBill(c, share.bill_id);
  return { ok: true, closed };
}

// ---------- router ----------

type H = (req: Request, c: Ctx, m: RegExpMatchArray) => Promise<Response>;
const routes: [string, RegExp, H][] = [];
const on = (method: string, re: RegExp, h: H) => routes.push([method, re, h]);

on('GET', /^\/api\/config$/, async (_r, c) => json({
  mode: c.pi.mode, sandbox: c.env.PI_SANDBOX !== '0', allergens: ALLERGENS, diets: DIETS,
}));

on('POST', /^\/api\/auth$/, async (req, c) => {
  const { accessToken } = await body<{ accessToken?: string }>(req);
  if (!accessToken || typeof accessToken !== 'string' || accessToken.length > 4096) throw bad('accessToken required');
  const user = await c.pi.me(accessToken); // server-side verification against GET /v2/me
  if (!user) throw new HttpError(401, 'Pi rejected the access token');
  await c.db.run('INSERT INTO users(uid,username,created_at) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET username=excluded.username',
    user.uid, user.username, c.now());
  const token = `sp_${rand(32)}`;
  await c.db.run('INSERT INTO sessions(token,uid,created_at,expires_at) VALUES(?,?,?,?)', token, user.uid, c.now(), c.now() + 7 * 864e5);
  return json({ session: token, user: { username: user.username } });
});

on('GET', /^\/api\/me$/, async (req, c) => {
  const s = await must(req, c);
  const p = await passportOf(c, s.uid);
  const venues = await c.db.all<any>('SELECT slug,name,tables_count FROM restaurants WHERE owner_uid=?', s.uid);
  return json({ user: { username: s.username }, passport: p, venues });
});

on('PUT', /^\/api\/passport$/, async (req, c) => {
  const s = await must(req, c);
  const b = await body(req);
  const avoid = cleanAllergens(b.avoid), diets = cleanDiets(b.diets);
  const share = b.share_with_kitchen === false ? 0 : 1;
  await c.db.run(`INSERT INTO passports(uid,avoid,diets,share_with_kitchen,updated_at) VALUES(?,?,?,?,?)
    ON CONFLICT(uid) DO UPDATE SET avoid=excluded.avoid, diets=excluded.diets, share_with_kitchen=excluded.share_with_kitchen, updated_at=excluded.updated_at`,
    s.uid, JSON.stringify(avoid), JSON.stringify(diets), share, c.now());
  return json({ avoid, diets, share_with_kitchen: !!share });
});

on('GET', /^\/api\/r\/([a-z0-9-]+)$/, async (req, c, m) => {
  const r = await restaurantBySlug(c, m[1]);
  const dishes = await c.db.all<any>('SELECT * FROM dishes WHERE restaurant_id=? ORDER BY sort', r.id);
  const s = await session(req, c);
  return json({
    restaurant: { slug: r.slug, name: r.name, tagline: r.tagline, tables: r.tables_count, demo: !!r.demo, owner: !!s && s.uid === r.owner_uid },
    dishes: dishes.map(dishOut),
  });
});

on('POST', /^\/api\/r\/([a-z0-9-]+)\/check$/, async (req, c, m) => {
  // Stateless safety check for PiNet visitors: no sign-in needed.
  const r = await restaurantBySlug(c, m[1]);
  const b = await body(req);
  const p = { avoid: cleanAllergens(b.avoid), diets: cleanDiets(b.diets) };
  const dishes = await c.db.all<any>('SELECT * FROM dishes WHERE restaurant_id=?', r.id);
  return json(Object.fromEntries(dishes.map((d) => [d.id, evaluate(
    { allergens: JSON.parse(d.allergens), traces: JSON.parse(d.traces), tags: JSON.parse(d.tags) }, p)])));
});

const tableRe = (rest: string) => new RegExp(`^/api/r/([a-z0-9-]+)/table/(\\d{1,3})${rest}$`);
async function tableCtx(c: Ctx, m: RegExpMatchArray) {
  const r = await restaurantBySlug(c, m[1]);
  const table = Number(m[2]);
  if (table < 1 || table > r.tables_count) throw bad('no such table');
  return { r, table };
}

on('GET', tableRe(''), async (req, c, m) => {
  const { r, table } = await tableCtx(c, m);
  const s = await session(req, c);
  return json(await billState(c, await openBill(c, r.id, table, false), s ?? undefined));
});

on('POST', tableRe('/items'), async (req, c, m) => {
  const s = await must(req, c);
  const { r, table } = await tableCtx(c, m);
  const { dishId, qty } = await body(req);
  const q = Number(qty ?? 1);
  if (!Number.isInteger(q) || q < 1 || q > 20) throw bad('qty 1-20');
  const d = await c.db.first<any>('SELECT * FROM dishes WHERE id=? AND restaurant_id=? AND available=1', dishId, r.id);
  if (!d) throw bad('dish not available');
  const bill = await openBill(c, r.id, table, true);
  await c.db.run('INSERT INTO bill_items(id,bill_id,dish_id,qty,price_milli,added_by,created_at) VALUES(?,?,?,?,?,?,?)',
    `i_${rand(12)}`, bill.id, d.id, q, d.price_milli, s.uid, c.now());
  return json(await billState(c, bill, s));
});

on('DELETE', /^\/api\/items\/(i_[a-z0-9]+)$/, async (req, c, m) => {
  const s = await must(req, c);
  const it = await c.db.first<any>('SELECT * FROM bill_items WHERE id=?', m[1]);
  if (!it || it.added_by !== s.uid) throw new HttpError(404, 'item not found');
  if (it.round_id) throw new HttpError(409, 'already sent to the kitchen');
  await c.db.run('DELETE FROM bill_items WHERE id=?', it.id);
  return json({ ok: true });
});

on('POST', tableRe('/send'), async (req, c, m) => {
  const s = await must(req, c);
  const { r, table } = await tableCtx(c, m);
  const bill = await openBill(c, r.id, table, false);
  if (!bill) throw bad('basket is empty');
  const items = await c.db.all<any>('SELECT * FROM bill_items WHERE bill_id=? AND round_id IS NULL', bill.id);
  if (!items.length) throw bad('basket is empty');
  const senders = [...new Set(items.map((i) => i.added_by))];
  const pps = [];
  for (const u of senders) { const p = await passportOf(c, u); if (p.share_with_kitchen) pps.push(p); }
  const n = (await c.db.first<any>('SELECT COUNT(*) AS n FROM rounds WHERE bill_id=?', bill.id))!.n + 1;
  const id = `rd_${rand(10)}`;
  await c.db.run('INSERT INTO rounds(id,bill_id,restaurant_id,table_no,round_no,sent_by,allergy_note,status,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
    id, bill.id, r.id, table, n, s.uid, JSON.stringify(kitchenNote(pps)), 'new', c.now());
  await c.db.run('UPDATE bill_items SET round_id=? WHERE bill_id=? AND round_id IS NULL', id, bill.id);
  return json(await billState(c, bill, s));
});

on('GET', /^\/api\/kitchen\/([a-z0-9-]+)$/, async (req, c, m) => {
  const r = await restaurantBySlug(c, m[1]);
  if (!isOwner(r, await session(req, c), c)) throw new HttpError(403, 'owner only');
  const rounds = await c.db.all<any>(
    "SELECT * FROM rounds WHERE restaurant_id=? AND status!='served' ORDER BY created_at", r.id);
  const out = [];
  for (const rd of rounds) {
    const items = await c.db.all<any>(
      'SELECT i.qty, d.name, d.allergens FROM bill_items i JOIN dishes d ON d.id=i.dish_id WHERE i.round_id=?', rd.id);
    const note: string[] = JSON.parse(rd.allergy_note);
    out.push({ id: rd.id, table: rd.table_no, no: rd.round_no, status: rd.status, at: rd.created_at, allergyNote: note,
      items: items.map((i) => {
        const al: string[] = JSON.parse(i.allergens);
        return { qty: i.qty, name: JSON.parse(i.name).en, conflict: al.filter((a) => note.includes(a)) };
      }) });
  }
  const bills = await c.db.all<any>("SELECT * FROM bills WHERE restaurant_id=? AND status='open'", r.id);
  const tables = [];
  for (const b of bills) {
    const st = await billState(c, b);
    tables.push({ table: b.table_no, totals: st.totals, paidShares: st.shares.filter((x: any) => x.status === 'paid').length });
  }
  return json({ restaurant: { name: r.name, slug: r.slug }, rounds: out, tables });
});

on('POST', /^\/api\/kitchen\/rounds\/(rd_[a-z0-9]+)$/, async (req, c, m) => {
  const rd = await c.db.first<any>('SELECT * FROM rounds WHERE id=?', m[1]);
  if (!rd) throw new HttpError(404, 'round not found');
  const r = await c.db.first<any>('SELECT * FROM restaurants WHERE id=?', rd.restaurant_id);
  if (!isOwner(r, await session(req, c), c)) throw new HttpError(403, 'owner only');
  const { status } = await body(req);
  if (!['new', 'cooking', 'ready', 'served'].includes(status)) throw bad('bad status');
  await c.db.run('UPDATE rounds SET status=? WHERE id=?', status, rd.id);
  return json({ ok: true });
});

on('POST', tableRe('/shares'), async (req, c, m) => {
  const s = await must(req, c);
  const { r, table } = await tableCtx(c, m);
  const b = await body(req);
  const mode: SplitMode = ['mine', 'equal', 'full'].includes(b.mode) ? b.mode : 'mine';
  const bill = await openBill(c, r.id, table, false);
  if (!bill) throw bad('nothing to pay');
  const items = await c.db.all<any>('SELECT * FROM bill_items WHERE bill_id=? AND round_id IS NOT NULL', bill.id);
  const shares = await c.db.all<any>('SELECT * FROM shares WHERE bill_id=?', bill.id);
  const base = shareBase(mode, s.uid, items, shares, Number(b.parts ?? 2));
  if (base <= 0) throw bad(mode === 'mine' ? 'nothing of yours left to pay' : 'nothing left to pay');
  const tip = tipFor(base, Number(b.tipPct ?? 0));
  // drop this user's stale unpaid shares on the bill
  await c.db.run("UPDATE shares SET status='cancelled' WHERE bill_id=? AND uid=? AND status='open'", bill.id, s.uid);
  const id = `sh_${rand(12)}`;
  await c.db.run('INSERT INTO shares(id,bill_id,uid,mode,base_milli,tip_milli,status,created_at) VALUES(?,?,?,?,?,?,?,?)',
    id, bill.id, s.uid, mode, base, tip, 'open', c.now());
  return json({
    shareId: id, base: toPi(base), tip: toPi(tip), amount: toPi(base + tip),
    memo: `${r.name} table ${table}`.slice(0, 60),
    metadata: { shareId: id, venue: r.slug, table },
  });
});

on('POST', /^\/api\/payments\/approve$/, async (req, c) => {
  const s = await must(req, c);
  const { paymentId } = await body(req);
  if (!paymentId || typeof paymentId !== 'string') throw bad('paymentId required');
  const p = await c.pi.getPayment(paymentId);
  if (!p) throw new HttpError(404, 'payment not found on Pi servers');
  const { share } = await validateForApproval(c, s, p);
  if (share.status === 'approved' && share.payment_id === paymentId) return json({ ok: true, already: true });
  if (share.status !== 'open') throw new HttpError(409, `share is ${share.status}`);
  // Re-check the balance at approval time: someone else may have paid meanwhile.
  const items = await c.db.all<any>('SELECT * FROM bill_items WHERE bill_id=? AND round_id IS NOT NULL', share.bill_id);
  const others = await c.db.all<any>('SELECT * FROM shares WHERE bill_id=? AND id!=?', share.bill_id, share.id);
  if (totals(items, others).outstanding < share.base_milli) throw new HttpError(409, 'bill changed, please recalculate');
  await c.db.run("UPDATE shares SET status='approved', payment_id=? WHERE id=?", paymentId, share.id);
  await c.pi.approve(paymentId);
  return json({ ok: true });
});

on('POST', /^\/api\/payments\/complete$/, async (req, c) => {
  const s = await must(req, c);
  const { paymentId, txid } = await body(req);
  if (!paymentId || !txid || typeof paymentId !== 'string' || typeof txid !== 'string') throw bad('paymentId and txid required');
  const share = await c.db.first<any>('SELECT * FROM shares WHERE payment_id=?', paymentId);
  if (!share || share.uid !== s.uid) throw new HttpError(404, 'unknown payment');
  const p = await c.pi.getPayment(paymentId);
  if (!p || p.user_uid !== s.uid) throw new HttpError(404, 'payment not found on Pi servers');
  if (p.transaction && p.transaction.txid !== txid) throw bad('txid does not match the payment');
  return json(await completeShare(c, share, paymentId, txid));
});

on('POST', /^\/api\/payments\/incomplete$/, async (req, c) => {
  // Called from Pi.authenticate's onIncompletePaymentFound.
  const s = await must(req, c);
  const { paymentId } = await body(req);
  const p = await c.pi.getPayment(String(paymentId ?? ''));
  if (!p || p.user_uid !== s.uid) throw new HttpError(404, 'payment not found');
  const share = await c.db.first<any>('SELECT * FROM shares WHERE id=?', String(p.metadata?.shareId ?? ''));
  if (p.transaction?.txid && share && share.uid === s.uid && toMilli(p.amount) === share.base_milli + share.tip_milli) {
    if (!share.payment_id) await c.db.run("UPDATE shares SET status='approved', payment_id=? WHERE id=?", p.identifier, share.id);
    const fresh = await c.db.first<any>('SELECT * FROM shares WHERE id=?', share.id);
    return json({ resolved: 'completed', ...(await completeShare(c, fresh, p.identifier, p.transaction.txid)) });
  }
  if (!p.transaction) {
    await c.pi.cancel(p.identifier);
    if (share) await c.db.run("UPDATE shares SET status='cancelled' WHERE id=? AND status!='paid'", share.id);
    return json({ resolved: 'cancelled' });
  }
  return json({ resolved: 'ignored' });
});

on('POST', /^\/api\/payments\/cancelled$/, async (req, c) => {
  const s = await must(req, c);
  const { paymentId } = await body(req);
  await c.db.run("UPDATE shares SET status='cancelled' WHERE payment_id=? AND uid=? AND status!='paid'", String(paymentId ?? ''), s.uid);
  return json({ ok: true });
});

// Mock Pi wallet (demo only): stands in for the Pi Browser payment sheet.
on('POST', /^\/api\/mock\/payments$/, async (req, c) => {
  if (c.pi.mode !== 'mock') throw new HttpError(404, 'not found');
  const s = await must(req, c);
  const b = await body(req);
  const amount = Number(b.amount);
  if (!(amount > 0 && amount < 1e6)) throw bad('bad amount');
  return json(await (c.pi as MockPlatform).create(s.uid, amount, String(b.memo ?? ''), b.metadata ?? {}));
});
on('POST', /^\/api\/mock\/payments\/(mockpay_[a-z0-9]+)\/sign$/, async (req, c, m) => {
  if (c.pi.mode !== 'mock') throw new HttpError(404, 'not found');
  const s = await must(req, c);
  try { return json(await (c.pi as MockPlatform).sign(m[1], s.uid)); } catch (e) { throw bad((e as Error).message); }
});

// Venue owner: create a venue and manage dishes.
on('POST', /^\/api\/venues$/, async (req, c) => {
  const s = await must(req, c);
  const b = await body(req);
  const name = String(b.name ?? '').trim().slice(0, 60);
  if (name.length < 2) throw bad('name required');
  const tables = Math.min(200, Math.max(1, Number(b.tables ?? 10) | 0));
  let slug = slugify(name);
  if (await c.db.first('SELECT 1 FROM restaurants WHERE slug=?', slug)) slug = `${slug}-${rand(4)}`;
  const count = (await c.db.first<any>('SELECT COUNT(*) AS n FROM restaurants WHERE owner_uid=?', s.uid))!.n;
  if (count >= 5) throw bad('venue limit reached');
  await c.db.run('INSERT INTO restaurants(id,slug,name,tagline,owner_uid,tables_count,demo,created_at) VALUES(?,?,?,?,?,?,0,?)',
    `r_${rand(10)}`, slug, name, String(b.tagline ?? '').slice(0, 120), s.uid, tables, c.now());
  return json({ slug });
});

on('POST', /^\/api\/venues\/([a-z0-9-]+)\/dishes$/, async (req, c, m) => {
  const s = await must(req, c);
  const r = await restaurantBySlug(c, m[1]);
  if (r.owner_uid !== s.uid) throw new HttpError(403, 'owner only');
  const b = await body(req);
  const name = String(b.name ?? '').trim().slice(0, 80);
  const price = Number(b.price);
  if (!name) throw bad('name required');
  if (!(price > 0 && price <= 100000)) throw bad('price must be > 0 Pi');
  const n = (await c.db.first<any>('SELECT COUNT(*) AS n FROM dishes WHERE restaurant_id=?', r.id))!.n;
  if (n >= 300) throw bad('dish limit reached');
  const id = `d_${rand(10)}`;
  await c.db.run('INSERT INTO dishes(id,restaurant_id,section,name,description,price_milli,allergens,traces,tags,available,sort) VALUES(?,?,?,?,?,?,?,?,?,1,?)',
    id, r.id, String(b.section ?? 'Mains').slice(0, 40), JSON.stringify({ en: name }),
    JSON.stringify({ en: String(b.description ?? '').slice(0, 300) }), toMilli(price),
    JSON.stringify(cleanAllergens(b.allergens)), JSON.stringify(cleanAllergens(b.traces)),
    JSON.stringify(cleanList(b.tags)), n);
  return json({ id });
});

on('PATCH', /^\/api\/dishes\/(d_[a-z0-9_]+)$/, async (req, c, m) => {
  const s = await must(req, c);
  const d = await c.db.first<any>('SELECT d.*, r.owner_uid FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE d.id=?', m[1]);
  if (!d || d.owner_uid !== s.uid) throw new HttpError(404, 'dish not found');
  const b = await body(req);
  if (typeof b.available === 'boolean') await c.db.run('UPDATE dishes SET available=? WHERE id=?', b.available ? 1 : 0, d.id);
  if (b.price !== undefined) {
    const p = Number(b.price);
    if (!(p > 0 && p <= 100000)) throw bad('bad price');
    await c.db.run('UPDATE dishes SET price_milli=? WHERE id=?', toMilli(p), d.id);
  }
  return json({ ok: true });
});

const TAGS = new Set(['vegan', 'vegetarian', 'spicy', 'alcohol', 'pork']);
function cleanList(v: unknown): string[] {
  return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && TAGS.has(x)))] : [];
}

let seeded = false;
export async function handleApi(req: Request, c: Ctx): Promise<Response> {
  const url = new URL(req.url);
  try {
    if (!seeded) { await seedDemo(c.db); seeded = true; }
    for (const [method, re, h] of routes) {
      if (method !== req.method) continue;
      const m = url.pathname.match(re);
      if (m) return await h(req, c, m);
    }
    return json({ error: 'not found' }, 404);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'server error' }, 500);
  }
}
export function resetSeedFlag() { seeded = false; }
