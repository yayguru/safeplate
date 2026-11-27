// All money is integer milli-Pi (1/1000 Pi) on the server. Pi amounts on the
// wire are decimal numbers; we never compare floats directly.
export const toMilli = (pi: number): number => Math.round(pi * 1000);
export const toPi = (milli: number): number => Math.round(milli) / 1000;
export const fmt = (milli: number): string => {
  const s = (milli / 1000).toFixed(3).replace(/\.?0+$/, '');
  return `${s} Pi`;
};

export interface BillLine { added_by: string; price_milli: number; qty: number }
export interface ShareLike { uid: string; base_milli: number; status: string }

export interface BillTotals {
  total: number;      // sum of all sent + basket items
  paid: number;       // shares settled on chain
  pending: number;    // shares approved, waiting for the blockchain tx
  outstanding: number;
}

export function totals(lines: BillLine[], shares: ShareLike[]): BillTotals {
  const total = lines.reduce((s, l) => s + l.price_milli * l.qty, 0);
  const paid = shares.filter((s) => s.status === 'paid').reduce((s, x) => s + x.base_milli, 0);
  const pending = shares.filter((s) => s.status === 'approved').reduce((s, x) => s + x.base_milli, 0);
  return { total, paid, pending, outstanding: Math.max(0, total - paid - pending) };
}

export type SplitMode = 'mine' | 'equal' | 'full';

/**
 * Server-authoritative amount for one guest's share. The client never sends
 * an amount; it sends a mode and we compute it here.
 */
export function shareBase(mode: SplitMode, uid: string, lines: BillLine[], shares: ShareLike[], parts = 2): number {
  const t = totals(lines, shares);
  if (t.outstanding <= 0) return 0;
  if (mode === 'full') return t.outstanding;
  if (mode === 'equal') {
    const n = Math.min(20, Math.max(2, Math.floor(parts)));
    return Math.min(t.outstanding, Math.ceil(t.total / n));
  }
  // mine: what this guest added, minus what they already paid or have in flight
  const mine = lines.filter((l) => l.added_by === uid).reduce((s, l) => s + l.price_milli * l.qty, 0);
  const already = shares.filter((s) => s.uid === uid && (s.status === 'paid' || s.status === 'approved'))
    .reduce((s, x) => s + x.base_milli, 0);
  return Math.min(t.outstanding, Math.max(0, mine - already));
}

export function tipFor(base: number, tipPct: number): number {
  const pct = [0, 5, 10, 15].includes(tipPct) ? tipPct : 0;
  return Math.round((base * pct) / 100);
}
