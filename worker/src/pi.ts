// Pi Platform API client (https://api.minepi.com/v2) plus a mock used only by
// the public demo when no Pi app is registered yet (PI_MODE=mock).
import type { DB } from './db';

export interface PiUser { uid: string; username: string }
export interface PaymentDTO {
  identifier: string;
  user_uid: string;
  amount: number;
  memo: string;
  metadata: Record<string, unknown>;
  direction?: string;
  network?: string;
  status: {
    developer_approved: boolean;
    transaction_verified: boolean;
    developer_completed: boolean;
    cancelled: boolean;
    user_cancelled: boolean;
  };
  transaction: null | { txid: string; verified: boolean; _link?: string };
}

export interface PiPlatform {
  readonly mode: 'live' | 'mock';
  me(accessToken: string): Promise<PiUser | null>;
  getPayment(id: string): Promise<PaymentDTO | null>;
  approve(id: string): Promise<PaymentDTO>;
  complete(id: string, txid: string): Promise<PaymentDTO>;
  cancel(id: string): Promise<PaymentDTO>;
}

export class LivePlatform implements PiPlatform {
  readonly mode = 'live' as const;
  constructor(private apiKey: string, private base = 'https://api.minepi.com/v2', private f: typeof fetch = fetch) {}
  async me(accessToken: string): Promise<PiUser | null> {
    const r = await this.f(`${this.base}/me`, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!r.ok) return null;
    const j = (await r.json()) as { uid?: string; username?: string };
    if (!j.uid) return null;
    return { uid: j.uid, username: j.username ?? 'pioneer' };
  }
  private async call(method: string, path: string, body?: unknown): Promise<Response> {
    return this.f(`${this.base}${path}`, {
      method,
      headers: { Authorization: `Key ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }
  async getPayment(id: string) {
    const r = await this.call('GET', `/payments/${encodeURIComponent(id)}`);
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`pi getPayment ${r.status}`);
    return (await r.json()) as PaymentDTO;
  }
  async approve(id: string) {
    const r = await this.call('POST', `/payments/${encodeURIComponent(id)}/approve`);
    if (!r.ok) throw new Error(`pi approve ${r.status}`);
    return (await r.json()) as PaymentDTO;
  }
  async complete(id: string, txid: string) {
    const r = await this.call('POST', `/payments/${encodeURIComponent(id)}/complete`, { txid });
    if (!r.ok) throw new Error(`pi complete ${r.status}`);
    return (await r.json()) as PaymentDTO;
  }
  async cancel(id: string) {
    const r = await this.call('POST', `/payments/${encodeURIComponent(id)}/cancel`);
    if (!r.ok) throw new Error(`pi cancel ${r.status}`);
    return (await r.json()) as PaymentDTO;
  }
}

/** Demo-only stand-in for the Pi servers. Never moves any Pi, test or real. */
export class MockPlatform implements PiPlatform {
  readonly mode = 'mock' as const;
  constructor(private db: DB) {}
  async me(accessToken: string): Promise<PiUser | null> {
    const m = /^mock:([a-z0-9_]{3,20})$/.exec(accessToken);
    if (!m) return null;
    return { uid: `mock-${m[1]}`, username: m[1] };
  }
  private dto(row: any): PaymentDTO {
    return {
      identifier: row.identifier,
      user_uid: row.user_uid,
      amount: row.amount,
      memo: row.memo,
      metadata: JSON.parse(row.metadata),
      direction: 'user_to_app',
      network: 'Pi Testnet (simulated)',
      status: {
        developer_approved: !!row.approved,
        transaction_verified: !!row.txid,
        developer_completed: !!row.completed,
        cancelled: !!row.cancelled,
        user_cancelled: false,
      },
      transaction: row.txid ? { txid: row.txid, verified: true } : null,
    };
  }
  async create(uid: string, amount: number, memo: string, metadata: unknown): Promise<PaymentDTO> {
    const id = `mockpay_${rand(10)}`;
    await this.db.run(
      'INSERT INTO mock_payments(identifier,user_uid,amount,memo,metadata,created_at) VALUES(?,?,?,?,?,?)',
      id, uid, amount, memo.slice(0, 140), JSON.stringify(metadata ?? {}), Date.now(),
    );
    return (await this.getPayment(id))!;
  }
  /** Simulates the user signing the tx in the Pi wallet (only after developer approval). */
  async sign(id: string, uid: string): Promise<PaymentDTO> {
    const p = await this.db.first<any>('SELECT * FROM mock_payments WHERE identifier=?', id);
    if (!p || p.user_uid !== uid) throw new Error('not found');
    if (!p.approved) throw new Error('not approved');
    if (!p.txid) await this.db.run('UPDATE mock_payments SET txid=? WHERE identifier=?', `mocktx_${rand(24)}`, id);
    return (await this.getPayment(id))!;
  }
  async getPayment(id: string) {
    const row = await this.db.first<any>('SELECT * FROM mock_payments WHERE identifier=?', id);
    return row ? this.dto(row) : null;
  }
  async approve(id: string) {
    await this.db.run('UPDATE mock_payments SET approved=1 WHERE identifier=?', id);
    return (await this.getPayment(id))!;
  }
  async complete(id: string, txid: string) {
    const p = await this.getPayment(id);
    if (!p || p.transaction?.txid !== txid) throw new Error('txid mismatch');
    await this.db.run('UPDATE mock_payments SET completed=1 WHERE identifier=?', id);
    return (await this.getPayment(id))!;
  }
  async cancel(id: string) {
    await this.db.run('UPDATE mock_payments SET cancelled=1 WHERE identifier=?', id);
    return (await this.getPayment(id))!;
  }
}

export function rand(n: number): string {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return [...a].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
}
