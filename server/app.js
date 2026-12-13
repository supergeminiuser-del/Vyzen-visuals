import { existsSync, statSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import compression from 'compression';
import {
  openDatabase,
  getSetting,
  recordDownload,
  getStats,
  listChangelog,
} from './db.js';
import {
  securityHeaders,
  corsMiddleware,
  generalLimiter,
  apiLimiter,
  downloadLimiter,
  hashIp,
  parseLimit,
  safeUserAgent,
} from './security.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FRONTEND_DIR = path.join(ROOT, 'visual site');
const FILES_DIR = path.join(ROOT, 'files');

function resolveModFile({ modFilePath, filesDir }) {
  const candidates = [];
  if (modFilePath) candidates.push(path.resolve(modFilePath));
  candidates.push(path.join(filesDir, 'vyzen.jar'));
  candidates.push(path.join(filesDir, 'vyzen.jar.placeholder.txt'));
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return null;
}

export function createApp(options = {}) {
  const dbPath = options.dbPath ?? process.env.DATABASE_PATH
    ?? (process.env.VERCEL ? '/tmp/vyzen.db' : path.join(ROOT, 'data', 'vyzen.db'));
  const filesDir = options.filesDir ?? FILES_DIR;
  const frontendDir = options.frontendDir ?? FRONTEND_DIR;
  const ipSalt = options.ipSalt ?? process.env.IP_HASH_SALT ?? randomBytes(16).toString('hex');
  const corsOrigins = options.corsOrigins ?? process.env.CORS_ALLOWED_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean);
  const trustProxy = options.trustProxy ?? process.env.TRUST_PROXY ?? false;

  const db = openDatabase(dbPath);
  const app = express();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', trustProxy === 'true' ? 1 : trustProxy);

  app.use(securityHeaders());
  app.use(corsMiddleware(corsOrigins));
  app.use(generalLimiter());
  app.use(compression());
  app.use(express.json({ limit: '10kb' }));

  app.get('/healthz', (_req, res) => res.json({ ok: true }));

  app.get('/favicon.ico', (_req, res) => {
    res.type('image/svg+xml').sendFile(path.join(frontendDir, 'icons', 'logo.svg'), {
      headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' },
    });
  });

  const api = express.Router();
  api.use(apiLimiter());

  api.get('/stats', (_req, res) => {
    const stats = getStats(db);
    const modFile = resolveModFile({
      modFilePath: options.modFilePath ?? process.env.MOD_FILE_PATH,
      filesDir,
    });
    let fileSizeBytes = null;
    try {
      if (modFile) fileSizeBytes = statSync(modFile).size;
    } catch {
      fileSizeBytes = null;
    }
    res.json({
      ...stats,
      latestVersion: getSetting(db, 'mod_version', '1.0.0'),
      modName: getSetting(db, 'mod_name', 'Vyzen'),
      fileSizeBytes,
    });
  });

  api.get('/changelog', (req, res) => {
    const limit = parseLimit(req.query.limit, 50, 1, 100);
    res.json({ entries: listChangelog(db, limit) });
  });

  app.use('/api', api);

  app.get(
    '/download',
    downloadLimiter(options.downloadLimit ?? {}),
    (req, res) => {
      const filePath = resolveModFile({
        modFilePath: options.modFilePath ?? process.env.MOD_FILE_PATH,
        filesDir,
      });
      if (!filePath) {
        return res.status(503).type('text/plain').send('The mod file is not available right now. Please try again later.');
      }
      // Defense in depth: the served file must live inside the files dir
      // (unless an explicit absolute MOD_FILE_PATH was configured).
      const explicit = options.modFilePath ?? process.env.MOD_FILE_PATH;
      if (!explicit) {
        const rel = path.relative(filesDir, filePath);
        if (rel.startsWith('..') || path.isAbsolute(rel)) {
          return res.status(500).type('text/plain').send('Download is misconfigured. Please try again later.');
        }
      }
      const version = getSetting(db, 'mod_version', '1.0.0');
      recordDownload(db, {
        version,
        fileName: path.basename(filePath),
        ipHash: hashIp(req.ip, ipSalt),
        userAgent: safeUserAgent(req.get('user-agent')),
      });
      const downloadName = filePath.endsWith('.jar') ? 'vyzen.jar' : path.basename(filePath);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${downloadName.replace(/[^A-Za-z0-9._-]/g, '_')}"`
      );
      return res.sendFile(filePath, (err) => {
        if (err && !res.headersSent) {
          res.status(500).type('text/plain').send('Download failed. Please try again.');
        }
      });
    }
  );

  app.use(
    express.static(frontendDir, {
      dotfiles: 'ignore',
      index: 'index.html',
      setHeaders(res, filePath) {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
        }
      },
    })
  );

  app.use((req, res) => {
    if (req.path.startsWith('/api/') || req.path === '/api') {
      return res.status(404).json({ error: 'Not found.' });
    }
    const notFound = path.join(frontendDir, '404.html');
    if (existsSync(notFound)) {
      return res.status(404).sendFile(notFound, { headers: { 'Cache-Control': 'no-cache' } });
    }
    return res.status(404).type('text/plain').send('Not found.');
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (res.headersSent) return;
    res.status(500).json({ error: 'Something went wrong on our side.' });
  });

  return { app, db };
}
