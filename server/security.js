import { createHash } from 'node:crypto';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cors from 'cors';

export function securityHeaders() {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'same-site' },
    referrerPolicy: { policy: 'no-referrer' },
  });
}

export function corsMiddleware(allowedOrigins) {
  if (!allowedOrigins || allowedOrigins.length === 0) {
    // Same-origin by default: no CORS headers emitted at all.
    return (_req, _res, next) => next();
  }
  return cors({
    origin(origin, cb) {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(new Error('CORS origin not allowed'));
    },
    methods: ['GET', 'HEAD'],
    maxAge: 600,
  });
}

export function generalLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 1000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests. Slow down and try again shortly.' },
  });
}

export function apiLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests. Slow down and try again shortly.' },
  });
}

export function downloadLimiter({ windowMs = 60 * 60 * 1000, max = 20 } = {}) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: 'Download limit reached for now (20 per hour). Please wait and try again.',
  });
}

/** Raw IPs are never stored — only a salted SHA-256 hash. */
export function hashIp(ip, salt) {
  return createHash('sha256').update(`${salt}:${ip ?? 'unknown'}`).digest('hex');
}

/** Strict integer query param; returns fallback for anything malformed/out of range. */
export function parseLimit(raw, fallback, min, max) {
  if (raw === undefined) return fallback;
  if (!/^\d{1,3}$/.test(String(raw))) return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isInteger(n) || n < min || n > max) return fallback;
  return n;
}

export function safeUserAgent(raw) {
  return String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 255);
}
