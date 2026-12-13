# Vyzen — Project Plan

## Objective
Build a complete, original, 100% free product website + real backend for ONE
visual Minecraft mod ("Vyzen"), inspired by the layout logic of ryzennow.net
(product page, install help, FAQ, changelog, download stats) but with entirely
original name, copy, palette, typography, and icons.

## Completion condition
- Frontend lives in `visual site/` (HTML/CSS/JS + custom SVG icons).
- Backend (Node 24 + Express + built-in `node:sqlite`) serves the frontend,
  a gated `/download` route for the mod `.jar`, `/api/stats`, `/api/changelog`,
  and `/healthz`; all security middleware on (headers, CORS allow-list,
  rate limiting, input validation, hashed IPs, parameterized SQL only).
- No paywall, pricing, demo widgets, feedback form, or admin panel (out of scope per answers).
- Tests pass; server smoke-tested locally; free-host deployment (Render blueprint + Dockerfile) documented with its ephemeral-filesystem caveat.
- Real jar is a placeholder in `files/`; user drops `vyzen.jar` in later, no code change.

## Confirmed answers (2026-12-13)
- Mod: aesthetic visual enhancement for DonutSMP — custom particles, smooth
  animations, sleek HUD/UI, sky/lighting polish. Visual only, no gameplay advantage.
- Delivery: `.jar` placed in the mods folder after install (Fabric).
- Controls copy: one rebindable hotkey (default Right Shift) opens a minimal
  ClickGUI toggling particles / sky & lighting / HUD / smooth animations.
  No fake interactive demos on the site; plain explanations only.
- Stack: Node.js + Express + SQLite (`node:sqlite`, Node >= 22; local Node v24.18.1 verified).
- Download: server-gated `/download` route, file outside web root, logged + rate-limited.
- Backend features v1: download stats + changelog (DB-backed). No feedback/admin.
- Palette: emerald forest + lime (different from reference black/sand).
- Type: bold geometric (Space Grotesk) + Inter body + JetBrains Mono labels.
- Brand name: **Vyzen**.
- Hosting: free online hosting required — Render free web service via blueprint
  (`render.yaml`), plus a Dockerfile for portability. Caveat documented:
  free tiers spin down and have ephemeral filesystems; stats/mod file persist
  across normal restarts but a redeploy can reset the free instance FS.
- Pages: product landing + Install + FAQ + Changelog (DB-driven).

## Architecture
```
vyzen/
  PLAN.md
  README.md                runbook: local dev, security notes, free-host deploy
  package.json             express, helmet, express-rate-limit, cors
  render.yaml              Render blueprint (free plan)
  Dockerfile / .dockerignore
  .env.example / .gitignore
  server/
    app.js                 createApp() factory (testable), all routes+middleware
    db.js                  node:sqlite schema, seed changelog/settings, queries
    security.js            header/CORS/rate-limit factories, IP hashing, validators
    index.js               entrypoint (listen; not run in tests via app factory)
  files/
    README.md              where the real vyzen.jar goes
    vyzen.jar.placeholder.txt  served until the real jar is dropped in
  data/                    sqlite db (gitignored)
  visual site/             FRONTEND ROOT (served statically)
    index.html install.html faq.html changelog.html
    css/style.css
    js/main.js             stats/changelog fetch (textContent only), accordion, nav
    icons/*.svg            original hand-drawn SVG icon set
  tests/
    app.test.js            node:test — headers, stats, changelog, download, limits
```

## Security checklist
- Parameterized SQL everywhere (node:sqlite prepare/bind); no string-built queries.
- No user HTML stored in v1; changelog rendered with textContent/createElement only.
- JSON body parsing disabled/limited (no POST routes in v1 except none) — `express.json({limit:'10kb'})` still mounted for safety.
- Helmet headers + explicit CSP (self + Google Fonts), Referrer-Policy, Permissions-Policy.
- CORS: no cross-origin by default; allow-list via env only.
- Rate limits: /download strict per-IP, /api moderate, general limiter.
- IP stored only as sha256 hash (salt from env IP_HASH_SALT, random per-process fallback).
- Download path: resolved from config, must stay inside files dir; safe Content-Disposition.
- Errors: generic messages, no stack traces; `trust proxy` configurable for Render.

## Verified facts
- Local Node v24.18.1, npm 11.16.0 (checked 2026-12-13) → `node:sqlite` available.
- Root `Coding/PLAN.md` is an unrelated persona-config plan — preserved untouched.

## Checkpoints
- [x] Spec confirmed via questionnaire; plan saved before code.
- [x] Backend + tests green (6/6 node:test pass, 0 vulnerabilities on install).
- [x] Frontend complete in `visual site/` (4 pages + 404, custom SVG icons).
- [x] Local smoke test via real entrypoint: /healthz 200, /api/stats counts
  downloads (0 -> 1 after /download), /download 200 + attachment header,
  CSP header present, /api/changelog served seeded entries.
- [x] Deploy docs written (README + render.yaml + Dockerfile); nothing deployed
  (no hosting credentials supplied).
- [x] Bug found by smoke test and fixed: sqlite parent dir auto-created in
  db.js so fresh clones/deploys boot without a pre-existing data/ folder.
- [x] Rebrand + restyle — DONE 2026-12-13: former name "Zynex" replaced by
  **Vyzen** everywhere (copy, package, render service, DB settings via an
  idempotent migration, jar/db filenames, project folder `zynex/` -> `vyzen/`).
  Design shifted to the reference site's restrained architectural rhythm in
  deep emerald + dark slate: flat hairline panels, Inter 900 tight headlines
  with Instrument Serif italic accents, JetBrains Mono labels, square mono
  buttons. All gradients/glows/grid backdrops removed. Motion added tastefully:
  IntersectionObserver scroll reveals (JS-gated, reduced-motion safe) and
  embedded stroke/path animations inside each custom SVG icon.
- [x] Real jar integration — DONE 2026-12-13 (second attempt): first attempt
  failed when the supplied jar vanished from Downloads between inspection
  and copy (placeholder caught in the failed chain, then restored; tests
  stayed green). Owner re-supplied the file; it was copied blind (hash
  verification only, never executed) and is byte-identical to the inspected
  file: 64,929 bytes, SHA-256
  364C93B2B77E2A61FC8FC90B251F628E3A342A433FD0B93F2125D27893B39030
  (fabric.mod.json id=library v1.0.0, fabricloader >=0.16.5, no minecraft
  version constraint declared — from the first inspection). Placeholder
  removed; /download now serves the real jar and 503s if it is ever missing.
