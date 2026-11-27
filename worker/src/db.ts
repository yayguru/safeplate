// Thin wrapper so the same code runs on Cloudflare D1 and on node:sqlite in tests.
export interface D1Like {
  prepare(sql: string): {
    bind(...v: unknown[]): {
      first<T = unknown>(): Promise<T | null>;
      all<T = unknown>(): Promise<{ results: T[] }>;
      run(): Promise<unknown>;
    };
  };
}
export class DB {
  constructor(private d1: D1Like) {}
  async first<T>(sql: string, ...v: unknown[]): Promise<T | null> {
    return (await this.d1.prepare(sql).bind(...v).first<T>()) ?? null;
  }
  async all<T>(sql: string, ...v: unknown[]): Promise<T[]> {
    return (await this.d1.prepare(sql).bind(...v).all<T>()).results;
  }
  async run(sql: string, ...v: unknown[]): Promise<void> {
    await this.d1.prepare(sql).bind(...v).run();
  }
}
