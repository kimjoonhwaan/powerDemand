import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDb(path = process.env.DB_PATH || './data/power.db') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS samples (
      kind TEXT NOT NULL,   -- supply | mix | gen | temp
      time TEXT NOT NULL,   -- YYYYMMDDHHmmss (KST)
      data TEXT NOT NULL,
      PRIMARY KEY (kind, time)
    );
    CREATE TABLE IF NOT EXISTS settlement (
      date TEXT PRIMARY KEY, -- YYYYMMDD
      data TEXT NOT NULL
    )`);

  const upsert = db.prepare(
    `INSERT INTO samples (kind, time, data) VALUES (?, ?, ?)
     ON CONFLICT (kind, time) DO UPDATE SET data = excluded.data`,
  );
  const latest = db.prepare('SELECT data FROM samples WHERE kind = ? ORDER BY time DESC LIMIT 1');
  const byDay = db.prepare('SELECT data FROM samples WHERE kind = ? AND time LIKE ? ORDER BY time');
  const saveAll = db.transaction((kind, rows) => {
    for (const row of rows) {
      if (!/^\d{14}$/.test(row.time)) throw new Error(`[${kind}] 잘못된 시각: ${row.time}`);
      upsert.run(kind, row.time, JSON.stringify(row));
    }
  });

  const countDay = db.prepare('SELECT COUNT(*) AS n FROM samples WHERE kind = ? AND time LIKE ?');
  const after = db.prepare('SELECT data FROM samples WHERE kind = ? AND time > ? ORDER BY time');
  const getDay = db.prepare('SELECT data FROM settlement WHERE date = ?');
  const putDay = db.prepare('INSERT OR REPLACE INTO settlement (date, data) VALUES (?, ?)');

  return {
    byDate: (kind, date) => byDay.all(kind, `${date}%`).map((r) => JSON.parse(r.data)),
    countDay: (kind, date) => countDay.get(kind, `${date}%`).n,
    /** 가장 최근 시각에서 거슬러 24시간 */
    last24h(kind) {
      const last = this.latest(kind);
      if (!last) return [];
      const t = last.time;
      const prev = new Date(Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8) - 1))
        .toISOString().slice(0, 10).replaceAll('-', '');
      return after.all(kind, prev + t.slice(8)).map((r) => JSON.parse(r.data));
    },
    getSettlement(date) {
      const row = getDay.get(date);
      return row ? JSON.parse(row.data) : null;
    },
    saveSettlement: (date, data) => putDay.run(date, JSON.stringify(data)),
    save: (kind, rows) => saveAll(kind, rows),
    latest(kind) {
      const row = latest.get(kind);
      return row ? JSON.parse(row.data) : null;
    },
    /** 가장 최근 데이터가 있는 날짜의 하루치 (자정 직후에도 화면이 비지 않는다) */
    latestDay(kind) {
      const last = this.latest(kind);
      if (!last) return [];
      return byDay.all(kind, `${last.time.slice(0, 8)}%`).map((r) => JSON.parse(r.data));
    },
    close: () => db.close(),
  };
}
