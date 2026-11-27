import test from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './d1-shim';
import { handleApi, makeCtx, resetSeedFlag, type Ctx } from '../worker/src/api';
import { DB } from '../worker/src/db';
import { LivePlatform, MockPlatform, type PaymentDTO, type PiPlatform } from '../worker/src/pi';

function setup(mode: 'mock' | 'live' = 'mock', pi?: PiPlatform) {
  resetSeedFlag();
  const env = { DB: makeD1(), PI_MODE: mode, PI_API_KEY: mode === 'live' ? 'test-key' : undefined };
  const c = makeCtx(env, pi ? { pi } : {});
  const call = async (method: string, path: string, body?: unknown, session?: string) => {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (session) headers.authorization = `Bearer ${session}`;
    const r = await handleApi(new Request(`http://x${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), c);
    return { status: r.status, json: (await r.json()) as any };
  };
  const login = async (name: string) => (await call('POST', '/api/auth', { accessToken: `mock:${name}` })).json.session as string;
  return { c, call, login };
}

async function payViaMock(t: ReturnType<typeof setup>, s: string, share: any) {
  const p = await t.call('POST', '/api/mock/payments', { amount: share.amount, memo: share.memo, metadata: share.metadata }, s);
  assert.equal(p.status, 200);
  const ap = await t.call('POST', '/api/payments/approve', { paymentId: p.json.identifier }, s);
  assert.equal(ap.status, 200, JSON.stringify(ap.json));
  const signed = await t.call('POST', `/api/mock/payments/${p.json.identifier}/sign`, {}, s);
  return t.call('POST', '/api/payments/complete', { paymentId: p.json.identifier, txid: signed.json.transaction.txid }, s);
}

test('config reports mock mode and the 14 allergens', async () => {
  const t = setup();
  const r = await t.call('GET', '/api/config');
  assert.equal(r.json.mode, 'mock');
  assert.equal(r.json.allergens.length, 14);
});

test('auth: bad token rejected, good token creates a session', async () => {
  const t = setup();
  assert.equal((await t.call('POST', '/api/auth', { accessToken: 'nope' })).status, 401);
  const r = await t.call('POST', '/api/auth', { accessToken: 'mock:ana_demo' });
  assert.equal(r.status, 200);
  assert.match(r.json.session, /^sp_/);
  const me = await t.call('GET', '/api/me', undefined, r.json.session);
  assert.equal(me.json.user.username, 'ana_demo');
  assert.equal((await t.call('GET', '/api/me', undefined, 'sp_' + 'a'.repeat(32))).status, 401);
});

test('PiNet visitors can check a menu without signing in', async () => {
  const t = setup();
  const menu = await t.call('GET', '/api/r/lumen-kitchen');
  assert.equal(menu.json.dishes.length, 12);
  const chk = await t.call('POST', '/api/r/lumen-kitchen/check', { avoid: ['peanuts'], diets: [] });
  assert.equal(chk.json.d_summer.verdict, 'contains');
  assert.equal(chk.json.d_lemonade.verdict, 'safe');
  assert.equal((await t.call('POST', '/api/r/lumen-kitchen/table/4/items', { dishId: 'd_pho' })).status, 401);
});

test('full table flow: two guests order, kitchen gets an anonymous allergy alert, both pay, bill closes', async () => {
  const t = setup();
  const ana = await t.login('ana_demo');
  const ben = await t.login('ben_demo');
  await t.call('PUT', '/api/passport', { avoid: ['peanuts', 'milk'], diets: [] }, ana);
  await t.call('POST', '/api/r/lumen-kitchen/table/4/items', { dishId: 'd_curry', qty: 1 }, ana);      // 12
  await t.call('POST', '/api/r/lumen-kitchen/table/4/items', { dishId: 'd_lemonade', qty: 1 }, ana);   // 3
  await t.call('POST', '/api/r/lumen-kitchen/table/4/items', { dishId: 'd_pizza', qty: 1 }, ben);      // 10
  const sent = await t.call('POST', '/api/r/lumen-kitchen/table/4/send', {}, ben);
  assert.equal(sent.json.rounds.length, 1);
  assert.equal(sent.json.totals.total, 25);

  const k = await t.call('GET', '/api/kitchen/lumen-kitchen');
  assert.equal(k.status, 200); // demo venue kitchen is public in mock mode
  const round = k.json.rounds[0];
  assert.deepEqual(round.allergyNote, ['milk', 'peanuts']);
  assert.ok(!JSON.stringify(round).includes('ana_demo'), 'kitchen must not see names');
  const pizza = round.items.find((i: any) => i.name === 'Margherita pizza');
  assert.deepEqual(pizza.conflict, ['milk']);

  const shareA = await t.call('POST', '/api/r/lumen-kitchen/table/4/shares', { mode: 'mine', tipPct: 10 }, ana);
  assert.equal(shareA.json.base, 15);
  assert.equal(shareA.json.amount, 16.5);
  const doneA = await payViaMock(t, ana, shareA.json);
  assert.equal(doneA.status, 200);
  assert.equal(doneA.json.closed, false);

  const shareB = await t.call('POST', '/api/r/lumen-kitchen/table/4/shares', { mode: 'full' }, ben);
  assert.equal(shareB.json.amount, 10);
  const doneB = await payViaMock(t, ben, shareB.json);
  assert.equal(doneB.json.closed, true);
  const st = await t.call('GET', '/api/r/lumen-kitchen/table/4');
  assert.equal(st.json.bill, null); // closed; next guest starts a fresh bill
});

test('approve rejects a payment whose amount was tampered with', async () => {
  const t = setup();
  const ana = await t.login('ana_demo');
  await t.call('POST', '/api/r/lumen-kitchen/table/2/items', { dishId: 'd_salmon' }, ana);
  await t.call('POST', '/api/r/lumen-kitchen/table/2/send', {}, ana);
  const share = await t.call('POST', '/api/r/lumen-kitchen/table/2/shares', { mode: 'full' }, ana);
  const p = await t.call('POST', '/api/mock/payments', { amount: 0.01, memo: 'x', metadata: share.json.metadata }, ana);
  const ap = await t.call('POST', '/api/payments/approve', { paymentId: p.json.identifier }, ana);
  assert.equal(ap.status, 400);
  assert.match(ap.json.error, /amount/);
});

test("approve rejects someone else's payment; complete rejects a wrong txid", async () => {
  const t = setup();
  const ana = await t.login('ana_demo');
  const eve = await t.login('eve_demo');
  await t.call('POST', '/api/r/lumen-kitchen/table/3/items', { dishId: 'd_pho' }, ana);
  await t.call('POST', '/api/r/lumen-kitchen/table/3/send', {}, ana);
  const share = await t.call('POST', '/api/r/lumen-kitchen/table/3/shares', { mode: 'full' }, ana);
  const p = await t.call('POST', '/api/mock/payments', { amount: share.json.amount, memo: 'x', metadata: share.json.metadata }, ana);
  assert.equal((await t.call('POST', '/api/payments/approve', { paymentId: p.json.identifier }, eve)).status, 403);
  assert.equal((await t.call('POST', '/api/payments/approve', { paymentId: p.json.identifier }, ana)).status, 200);
  await t.call('POST', `/api/mock/payments/${p.json.identifier}/sign`, {}, ana);
  const bad = await t.call('POST', '/api/payments/complete', { paymentId: p.json.identifier, txid: 'forged' }, ana);
  assert.equal(bad.status, 400);
});

test('approval re-checks the balance: two people paying the whole bill at once', async () => {
  const t = setup();
  const ana = await t.login('ana_demo');
  const ben = await t.login('ben_demo');
  await t.call('POST', '/api/r/lumen-kitchen/table/5/items', { dishId: 'd_bibim' }, ana);
  await t.call('POST', '/api/r/lumen-kitchen/table/5/send', {}, ana);
  const sa = await t.call('POST', '/api/r/lumen-kitchen/table/5/shares', { mode: 'full' }, ana);
  const sb = await t.call('POST', '/api/r/lumen-kitchen/table/5/shares', { mode: 'full' }, ben);
  assert.equal((await payViaMock(t, ana, sa.json)).status, 200);
  const p = await t.call('POST', '/api/mock/payments', { amount: sb.json.amount, memo: 'x', metadata: sb.json.metadata }, ben);
  const ap = await t.call('POST', '/api/payments/approve', { paymentId: p.json.identifier }, ben);
  assert.equal(ap.status, 409);
});

test('incomplete payment found at sign-in is completed server-side', async () => {
  const t = setup();
  const ana = await t.login('ana_demo');
  await t.call('POST', '/api/r/lumen-kitchen/table/6/items', { dishId: 'd_gambas' }, ana);
  await t.call('POST', '/api/r/lumen-kitchen/table/6/send', {}, ana);
  const share = await t.call('POST', '/api/r/lumen-kitchen/table/6/shares', { mode: 'full' }, ana);
  const p = await t.call('POST', '/api/mock/payments', { amount: share.json.amount, memo: 'x', metadata: share.json.metadata }, ana);
  await t.call('POST', '/api/payments/approve', { paymentId: p.json.identifier }, ana);
  await t.call('POST', `/api/mock/payments/${p.json.identifier}/sign`, {}, ana);
  // app crashed before /complete; Pi.authenticate reports the payment as incomplete
  const r = await t.call('POST', '/api/payments/incomplete', { paymentId: p.json.identifier }, ana);
  assert.equal(r.json.resolved, 'completed');
  assert.equal(r.json.closed, true);
});

test('kitchen of a real venue is owner-only; owners can build a menu', async () => {
  const t = setup();
  const owner = await t.login('owner_one');
  const guest = await t.login('guest_one');
  const v = await t.call('POST', '/api/venues', { name: 'Pita & Co', tables: 4 }, owner);
  assert.equal(v.json.slug, 'pita-co');
  const d = await t.call('POST', '/api/venues/pita-co/dishes', { name: 'Falafel wrap', price: 4.5, allergens: ['gluten', 'sesame', 'bogus'], tags: ['vegan'] }, owner);
  assert.equal(d.status, 200);
  assert.equal((await t.call('POST', '/api/venues/pita-co/dishes', { name: 'x', price: 1 }, guest)).status, 403);
  assert.equal((await t.call('GET', '/api/kitchen/pita-co', undefined, guest)).status, 403);
  assert.equal((await t.call('GET', '/api/kitchen/pita-co', undefined, owner)).status, 200);
  const menu = await t.call('GET', '/api/r/pita-co');
  assert.deepEqual(menu.json.dishes[0].allergens, ['gluten', 'sesame']);
  assert.equal(menu.json.dishes[0].price, 4.5);
  assert.equal((await t.call('POST', '/api/venues', { name: 'Pi Pizza' }, owner)).json.slug, 'venue-pi-pizza'); // no "pi" prefix domains
});

// ---- live mode against a fake Pi Platform API ----
function fakePi() {
  const calls: { url: string; auth: string; method: string; body?: string }[] = [];
  const payments = new Map<string, PaymentDTO>();
  const f = (async (url: string, init: RequestInit = {}) => {
    const auth = (init.headers as any)?.Authorization ?? '';
    calls.push({ url, auth, method: init.method ?? 'GET', body: init.body as string });
    const u = new URL(url);
    if (u.pathname === '/v2/me') return auth === 'Bearer good-token' ? Response.json({ uid: 'uid-123', username: 'real_pioneer' }) : new Response('', { status: 401 });
    if (auth !== 'Key test-key') return new Response('', { status: 401 });
    const m = u.pathname.match(/^\/v2\/payments\/([^/]+)(?:\/(approve|complete|cancel))?$/);
    const p = m && payments.get(m[1]);
    if (!p) return new Response('', { status: 404 });
    if (m![2] === 'approve') p.status.developer_approved = true;
    if (m![2] === 'complete') p.status.developer_completed = true;
    return Response.json(p);
  }) as unknown as typeof fetch;
  return { calls, payments, f };
}

test('live mode: verifies the user via GET /v2/me and approves via Server API Key', async () => {
  const fp = fakePi();
  const live = new LivePlatform('test-key', 'https://api.minepi.com/v2', fp.f);
  const t = setup('live', live);
  assert.equal((await t.call('GET', '/api/config')).json.mode, 'live');
  assert.equal((await t.call('POST', '/api/auth', { accessToken: 'mock:ana_demo' })).status, 401); // mock tokens do nothing in live mode
  const s = (await t.call('POST', '/api/auth', { accessToken: 'good-token' })).json.session;
  assert.ok(fp.calls.some((c) => c.url.endsWith('/v2/me') && c.auth === 'Bearer good-token'));
  assert.equal((await t.call('POST', '/api/mock/payments', { amount: 1 }, s)).status, 404);
  await t.call('POST', '/api/r/lumen-kitchen/table/1/items', { dishId: 'd_beer', qty: 2 }, s);
  await t.call('POST', '/api/r/lumen-kitchen/table/1/send', {}, s);
  const share = (await t.call('POST', '/api/r/lumen-kitchen/table/1/shares', { mode: 'full' }, s)).json;
  fp.payments.set('pay_1', {
    identifier: 'pay_1', user_uid: 'uid-123', amount: 8, memo: share.memo, metadata: share.metadata, direction: 'user_to_app', network: 'Pi Testnet',
    status: { developer_approved: false, transaction_verified: false, developer_completed: false, cancelled: false, user_cancelled: false }, transaction: null,
  });
  assert.equal((await t.call('POST', '/api/payments/approve', { paymentId: 'pay_1' }, s)).status, 200);
  assert.ok(fp.calls.some((c) => c.url.endsWith('/v2/payments/pay_1/approve') && c.method === 'POST' && c.auth === 'Key test-key'));
  fp.payments.get('pay_1')!.transaction = { txid: 'tx_abc', verified: true };
  const done = await t.call('POST', '/api/payments/complete', { paymentId: 'pay_1', txid: 'tx_abc' }, s);
  assert.equal(done.status, 200);
  const comp = fp.calls.find((c) => c.url.endsWith('/v2/payments/pay_1/complete'))!;
  assert.deepEqual(JSON.parse(comp.body!), { txid: 'tx_abc' });
  assert.equal(done.json.closed, true);
});

test('mock platform refuses to sign before developer approval', async () => {
  const db = new DB(makeD1());
  const m = new MockPlatform(db);
  const p = await m.create('u1', 1, 'memo', {});
  await assert.rejects(() => m.sign(p.identifier, 'u1'), /not approved/);
});
