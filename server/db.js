import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS downloads (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  version    TEXT NOT NULL,
  file_name  TEXT NOT NULL,
  ip_hash    TEXT NOT NULL,
  user_agent TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_downloads_created ON downloads(created_at);
CREATE TABLE IF NOT EXISTS changelog (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  version    TEXT NOT NULL UNIQUE,
  title      TEXT NOT NULL,
  released_at TEXT NOT NULL,
  notes      TEXT NOT NULL,
  published  INTEGER NOT NULL DEFAULT 1
);
`;

const SEED_CHANGELOG = [
  {
    version: '1.0.0',
    title: 'Vyzen 1.0 — first public release',
    releasedAt: '2026-12-13',
    notes: [
      'Custom particle trails and ambient sparkle effects, each toggleable in the ClickGUI.',
      'Sky and lighting polish: softer fog blending and warmer sunset tones.',
      'Clean HUD elements — compact status readouts that stay out of the way.',
      'Smooth camera and menu animations throughout.',
      'One rebindable hotkey (Right Shift by default) opens and closes the ClickGUI.',
    ],
  },
  {
    version: '0.9.1',
    title: 'Beta build 2 — fixes and tuning',
    releasedAt: '2026-12-06',
    notes: [
      'Fixed particle effects occasionally lingering after toggling them off.',
      'Reduced HUD redraw cost when many players are nearby.',
      'ClickGUI now remembers the last open category between sessions.',
    ],
  },
  {
    version: '0.9.0',
    title: 'Beta build 1 — closed testing',
    releasedAt: '2026-11-29',
    notes: [
      'First internal build shared with a small group of DonutSMP players.',
      'Core visual systems in place: particles, sky/lighting, HUD, animations.',
    ],
  },
];

const SEED_SETTINGS = [
  ['mod_version', '1.0.0'],
  ['mod_name', 'Vyzen'],
];

export function openDatabase(dbPath) {
  mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);

  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)'
  );
  for (const [k, v] of SEED_SETTINGS) insertSetting.run(k, v);

  // Rebrand migration (2026-12-13): rename any pre-existing records in
  // databases created under the former name. Idempotent.
  db.prepare("UPDATE settings SET value = 'Vyzen' WHERE key = 'mod_name'").run();
  db.prepare(
    "UPDATE changelog SET title = replace(title, 'Zynex', 'Vyzen'), notes = replace(notes, 'Zynex', 'Vyzen')"
  ).run();

  const count = db.prepare('SELECT COUNT(*) AS n FROM changelog').get();
  if (count.n === 0) {
    const insert = db.prepare(
      'INSERT INTO changelog(version, title, released_at, notes) VALUES (?, ?, ?, ?)'
    );
    for (const e of SEED_CHANGELOG) {
      insert.run(e.version, e.title, e.releasedAt, JSON.stringify(e.notes));
    }
  }
  return db;
}

export function getSetting(db, key, fallback = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function recordDownload(db, { version, fileName, ipHash, userAgent }) {
  db.prepare(
    'INSERT INTO downloads(created_at, version, file_name, ip_hash, user_agent) VALUES (?, ?, ?, ?, ?)'
  ).run(new Date().toISOString(), version, fileName, ipHash, userAgent);
}

export function getStats(db) {
  const total = db.prepare('SELECT COUNT(*) AS n FROM downloads').get().n;
  const todayRow = db
    .prepare("SELECT COUNT(*) AS n FROM downloads WHERE substr(created_at, 1, 10) = date('now')")
    .get();
  return { totalDownloads: total, downloadsToday: todayRow.n };
}

export function listChangelog(db, limit) {
  const rows = db
    .prepare(
      'SELECT version, title, released_at, notes FROM changelog WHERE published = 1 ORDER BY released_at DESC, id DESC LIMIT ?'
    )
    .all(limit);
  return rows.map((r) => ({
    version: r.version,
    title: r.title,
    releasedAt: r.released_at,
    notes: JSON.parse(r.notes),
  }));
}
