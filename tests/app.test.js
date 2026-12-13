import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';

let server;
let base;
let tmp;
let db;

before(async () => {
  tmp = mkdtempSync(path.join(tmpdir(), 'vyzen-test-'));
  const fixtureFiles = path.join(tmp, 'files');
  mkdirSync(fixtureFiles, { recursive: true });
  writeFileSync(path.join(fixtureFiles, 'vyzen.jar.placeholder.txt'), 'VYZEN PLACEHOLDER fixture\n');
  ({ app: server, db } = createApp({
    dbPath: path.join(tmp, 'test.db'),
    filesDir: fixtureFiles,
    ipSalt: 'test-salt',
    downloadLimit: { windowMs: 60_000, max: 3 },
  }));
  await new Promise((resolve) => { server = server.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  try { db.close(); } catch { /* noop */ }
  rmSync(tmp, { recursive: true, force: true });
});

test('security headers are present', async () => {
  const res = await fetch(`${base}/healthz`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-security-policy') ?? '', /default-src 'self'/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('stats start at zero and report the latest version', async () => {
  const res = await fetch(`${base}/api/stats`);
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.totalDownloads, 0);
  assert.equal(j.latestVersion, '1.0.0');
  assert.equal(j.modName, 'Vyzen');
  assert.equal(typeof j.fileSizeBytes, 'number');
  assert.ok(j.fileSizeBytes > 0);
});

test('favicon.ico serves the SVG logo instead of 404', async () => {
  const res = await fetch(`${base}/favicon.ico`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /image\/svg/);
});

test('homepage carries the mobile-menu download entry', async () => {
  const res = await fetch(`${base}/`);
  const html = await res.text();
  assert.match(html, /class="nav-download" href="\/download"/);
  assert.match(html, /id="primary-nav"/);
  assert.match(html, /aria-controls="primary-nav"/);
});

test('changelog returns seeded entries newest-first, limit validated', async () => {
  const res = await fetch(`${base}/api/changelog?limit=2`);
  const j = await res.json();
  assert.equal(j.entries.length, 2);
  assert.equal(j.entries[0].version, '1.0.0');
  assert.ok(Array.isArray(j.entries[0].notes));

  const bad = await fetch(`${base}/api/changelog?limit=9999`);
  const jb = await bad.json();
  assert.equal(jb.entries.length, 3); // clamped to fallback, never errors
});

test('unknown API route is a JSON 404, unknown page is an HTML 404', async () => {
  const apiRes = await fetch(`${base}/api/nope`);
  assert.equal(apiRes.status, 404);
  assert.match(apiRes.headers.get('content-type') ?? '', /application\/json/);

  const pageRes = await fetch(`${base}/does-not-exist`);
  assert.equal(pageRes.status, 404);
  assert.match(pageRes.headers.get('content-type') ?? '', /text\/html/);
});

test('frontend is served and files/ is NOT statically exposed', async () => {
  const home = await fetch(`${base}/`);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Vyzen/);

  const leak = await fetch(`${base}/files/vyzen.jar.placeholder.txt`);
  assert.equal(leak.status, 404);
});

test('download serves a file, logs it, and rate-limits', async () => {
  const first = await fetch(`${base}/download`, { redirect: 'manual' });
  assert.equal(first.status, 200);
  assert.match(first.headers.get('content-disposition') ?? '', /attachment/);
  const body = await first.text();
  assert.match(body, /PLACEHOLDER|VYZEN|Vyzen/i);

  const stats = await (await fetch(`${base}/api/stats`)).json();
  assert.equal(stats.totalDownloads, 1);
  assert.equal(stats.downloadsToday, 1);

  // Stored rows must contain a hash, never a raw IP.
  const row = db.prepare('SELECT ip_hash FROM downloads LIMIT 1').get();
  assert.match(row.ip_hash, /^[a-f0-9]{64}$/);
  assert.ok(!row.ip_hash.includes('127.0.0.1'));

  await fetch(`${base}/download`);
  await fetch(`${base}/download`);
  const limited = await fetch(`${base}/download`);
  assert.equal(limited.status, 429);
});
