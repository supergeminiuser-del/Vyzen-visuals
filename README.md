# Vyzen — website + backend

A completely free product site for **one** visual Minecraft mod (Vyzen):
custom particles, sky/lighting polish, a cleaner HUD, and smooth animations
for DonutSMP players. No paywall, no accounts, no demo widgets — just the
download, the install guide, the changelog, and the FAQ.

## Project layout

```
vyzen/
├── visual site/          # FRONTEND ROOT (what visitors see)
│   ├── index.html  install.html  faq.html  changelog.html  404.html
│   ├── css/style.css
│   ├── js/main.js        stats + changelog fetchers (textContent-only rendering)
│   └── icons/*.svg       original hand-drawn icon set
├── server/
│   ├── index.js          entrypoint (listen)
│   ├── app.js            routes: /download, /api/stats, /api/changelog, /healthz
│   ├── db.js             node:sqlite schema + seed data
│   └── security.js       helmet/CSP, CORS allow-list, rate limits, IP hashing
├── files/                the mod jar lives here (vyzen.jar) — served only via /download
├── data/                 SQLite database (created on first run, gitignored)
└── tests/app.test.js     node:test suite (headers, stats, changelog, download, limits)
```

## Going live with the real mod file

The real jar is already integrated: `files/vyzen.jar`
(64,929 bytes, SHA-256 `364C93B2B77E2A61FC8FC90B251F628E3A342A433FD0B93F2125D27893B39030`,
supplied 2026-12-13). `/download` serves it with counting and rate limiting;
if the file is ever missing the route returns 503 rather than a stand-in.

To ship a newer build: replace `files/vyzen.jar` with the new jar, update the
hash in `files/README.md`, and redeploy. No code changes.

## Run locally

Requires Node.js >= 22 (uses the built-in `node:sqlite` — no native builds).

```powershell
npm install
npm start          # http://localhost:3000
npm test           # runs the test suite
```

Configuration is via environment variables — see `.env.example`:
`PORT`, `HOST`, `DATABASE_PATH`, `MOD_FILE_PATH`, `IP_HASH_SALT`,
`CORS_ALLOWED_ORIGINS`, `TRUST_PROXY`.

## Deploy free (Render)

This repo ships a `render.yaml` blueprint for a **free Render web service**:

1. Push this folder to a GitHub repo.
2. In Render: **New + → Blueprint**, point it at the repo. Render reads
   `render.yaml` and creates the service (Node 22, `npm install`, `npm start`,
   health check on `/healthz`).
3. Set `IP_HASH_SALT` to a long random string in the service's env settings.
4. Commit `files/vyzen.jar` to the repo before deploying so the free
   instance serves the real mod.

**Free-tier caveats (read before relying on it):**
- The instance spins down after ~15 minutes idle; the first request after
  that takes ~30–60s to wake. Normal for free tiers.
- The filesystem is ephemeral: the SQLite DB (`data/vyzen.db`) and any
  uncommitted files reset on redeploy. Download counts restart from zero
  after a redeploy unless you upgrade to a paid instance with a persistent
  disk (mount it at `data/` and keep `DATABASE_PATH` as-is).
- Rate limiting is in-memory per instance — correct for a single free
  instance; behind multiple instances you'd need a shared store.

Prefer a different host? The included `Dockerfile` runs the same app on any
container host (Northflak, Fly.io, a VPS, …) with `docker build -t vyzen .`
then `docker run -p 3000:3000 vyzen`. Set the same env vars either way.

### Deploy on Vercel (project: vyzen-visual)

The repo ships `vercel.json` + `api/index.js`: every path rewrites to the same
Express app running as a serverless function, with `files/`, `visual site/`
and `server/` bundled via `includeFiles`.

```powershell
npm i -g vercel
vercel login                      # approve in the browser
vercel link --project vyzen-visual --yes
vercel env add IP_HASH_SALT production   # paste a long random value when prompted
vercel deploy --prod
```

Caveats on the free tier: the SQLite DB lives in `/tmp` and resets on cold
starts (download counts restart), and rate limiting is per-instance. The
site, changelog and `/download` itself work immediately; move stats to a
persistent store (e.g. Turso/libSQL) later if counts need to stick.

## Security notes

- Parameterized SQL only (`node:sqlite` prepared statements).
- Helmet headers + strict CSP (`default-src 'self'`; Google Fonts allowed for
  styles/fonts only). No inline scripts — all JS is in `js/main.js`.
- API data is rendered with `textContent`/`createElement` — never `innerHTML` —
  so changelog text can't become markup (XSS-safe by construction).
- CORS is same-origin by default; cross-origin is opt-in via
  `CORS_ALLOWED_ORIGINS` (comma-separated).
- Rate limits: 20 downloads/hour/IP on `/download`, 300 requests/15min on
  `/api/*`, 1000/15min globally. Download beyond the limit returns HTTP 429.
- Downloader IPs are stored only as salted SHA-256 hashes. User agents are
  control-character-stripped and truncated. No raw IPs, no cookies, no accounts.
- The served file path is resolved server-side and confined to `files/`
  (unless you explicitly set `MOD_FILE_PATH`); `files/` is never exposed as
  static content. Dotfiles are ignored by the static server.
- JSON body parsing is capped at 10kb; v1 exposes no POST routes at all.
- Errors are generic — no stack traces or filesystem paths leak to clients.

## API

| Route | Description |
|---|---|
| `GET /download` | Streams `files/vyzen.jar` (or the placeholder), logs the download, rate-limited. |
| `GET /api/stats` | `{ totalDownloads, downloadsToday, latestVersion, modName }` |
| `GET /api/changelog?limit=50` | `{ entries: [{ version, title, releasedAt, notes[] }] }`, newest first. `limit` validated 1–100. |
| `GET /healthz` | `{ ok: true }` — used by host health checks. |

Updating the changelog / version: edit the `settings` and `changelog` tables
in the SQLite DB (e.g. with any SQLite browser), or change the seed data in
`server/db.js` before first run. `latestVersion` drives the version chip on
the homepage and the version stamped on each download row.
"# Vyzen-visuals" 
