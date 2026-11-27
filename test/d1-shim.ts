// Minimal Cloudflare D1 stand-in on node:sqlite for tests and the local dev server.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function makeD1(file = ':memory:') {
  const db = new DatabaseSync(file);
  db.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
  const norm = (v: unknown[]) => v.map((x) => (typeof x === 'boolean' ? (x ? 1 : 0) : x === undefined ? null : x));
  return {
    prepare(sql: string) {
      return {
        bind(...v: unknown[]) {
          return {
            async first<T>() { return ((db.prepare(sql).get(...(norm(v) as any[])) as T) ?? null); },
            async all<T>() { return { results: db.prepare(sql).all(...(norm(v) as any[])) as T[] }; },
            async run() { return db.prepare(sql).run(...(norm(v) as any[])); },
          };
        },
      };
    },
  };
}
