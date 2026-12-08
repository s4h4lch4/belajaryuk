import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './env';
import { createAuth, getSessionUser } from './auth';
import { getDb } from './db';
import { appSettings } from './db/schema';
import { getUserAccessSummary } from './lib/helpers';
import { mergeSiteConfig } from './lib/site-config';
import { programsRoute } from './routes/programs';
import { tryoutRoute } from './routes/tryout';
import { materialsRoute } from './routes/materials';
import { flashcardsRoute } from './routes/flashcards';
import { progressRoute } from './routes/progress';
import { commerceRoute } from './routes/commerce';
import { affiliateRoute } from './routes/affiliate';
import { adminRoute } from './routes/admin';

const app = new Hono<{ Bindings: Env }>();

// Lightweight per-isolate rate limiter for auth & email endpoints
const rateBucket = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, limit: number, windowMs: number): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const entry = rateBucket.get(key);
  if (!entry || now >= entry.resetAt) {
    rateBucket.set(key, { count: 1, resetAt: now + windowMs });
    if (rateBucket.size > 5000) {
      for (const [k, v] of rateBucket) {
        if (now >= v.resetAt) rateBucket.delete(k);
      }
    }
    return { allowed: true, remaining: Math.max(0, limit - 1), retryAfterSec: Math.ceil(windowMs / 1000) };
  }
  entry.count += 1;
  const remaining = Math.max(0, limit - entry.count);
  const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  return { allowed: entry.count <= limit, remaining, retryAfterSec };
}

// Global security headers middleware (HSTS, CSP, X-Frame-Options, nosniff, Referrer-Policy)
app.use('*', async (c, next) => {
  await next();
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('X-Frame-Options', 'DENY');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  c.header(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  );
});

app.use('/api/*', cors({ origin: (origin) => origin || '*', credentials: true }));

// Rate limiting for sensitive auth & email routes
app.use('/api/auth/*', async (c, next) => {
  if (c.req.method === 'POST') {
    const path = new URL(c.req.url).pathname;
    const ip = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || 'unknown';
    const isEmailTrigger = path.includes('password') || path.includes('verification');
    const limit = isEmailTrigger ? 5 : 15;
    const rl = checkRateLimit(`${ip}:${path}`, limit, 60_000);
    c.header('X-RateLimit-Limit', String(limit));
    c.header('X-RateLimit-Remaining', String(rl.remaining));
    if (!rl.allowed) {
      c.header('Retry-After', String(rl.retryAfterSec));
      return c.json({ error: 'Terlalu banyak percobaan. Silakan coba lagi dalam 1 menit.' }, 429);
    }
  }
  await next();
});

app.use('/api/verify-email/resend', async (c, next) => {
  if (c.req.method === 'POST') {
    const ip = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || 'unknown';
    const rl = checkRateLimit(`${ip}:verify-resend`, 3, 60_000);
    c.header('X-RateLimit-Limit', '3');
    c.header('X-RateLimit-Remaining', String(rl.remaining));
    if (!rl.allowed) {
      c.header('Retry-After', String(rl.retryAfterSec));
      return c.json({ error: 'Terlalu banyak permintaan kirim ulang email. Tunggu 1 menit.' }, 429);
    }
  }
  await next();
});

// Better Auth handler (passes Cloudflare waitUntil so async emails complete reliably)
app.all('/api/auth/*', async (c) => {
  const waitUntil = c.executionCtx?.waitUntil
    ? c.executionCtx.waitUntil.bind(c.executionCtx)
    : undefined;
  const auth = createAuth(c.env, c.req.url, waitUntil);
  return auth.handler(c.req.raw);
});

// Current authenticated user + access summary
app.get('/api/me', async (c) => {
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) {
    return c.json({ user: null, access: null });
  }
  const db = getDb(c.env.DB);
  const access = await getUserAccessSummary(db, currentUser.id, currentUser.role);
  return c.json({
    user: {
      id: currentUser.id,
      name: currentUser.name,
      email: currentUser.email,
      emailVerified: currentUser.emailVerified,
      role: currentUser.role,
      streakCount: currentUser.streakCount,
      lastActiveDate: currentUser.lastActiveDate,
    },
    access: {
      hasMembership: access.hasMembership,
      hasAllTryouts: access.hasAllTryouts,
      remainingTryoutQuota: access.remainingTryoutQuota,
      membershipExpiresAt: access.membershipExpiresAt,
    },
  });
});

// Resend verification email with explicit Brevo status/error feedback
app.post('/api/verify-email/resend', async (c) => {
  const currentUser = await getSessionUser(c.env, c.req.raw);
  if (!currentUser) return c.json({ error: 'Silakan login terlebih dahulu.' }, 401);
  if (currentUser.emailVerified) return c.json({ ok: true, message: 'Email kamu sudah terverifikasi.' });
  if (!c.env.BREVO_API_KEY) {
    return c.json({ error: 'BREVO_API_KEY belum terpasang di Cloudflare Secrets.' }, 400);
  }
  if (!c.env.EMAIL_FROM) {
    return c.json({ error: 'EMAIL_FROM belum terpasang di Cloudflare Secrets.' }, 400);
  }

  try {
    const waitUntil = c.executionCtx?.waitUntil
      ? c.executionCtx.waitUntil.bind(c.executionCtx)
      : undefined;
    const auth = createAuth(c.env, c.req.url, waitUntil);
    const origin = c.env.BETTER_AUTH_URL || new URL(c.req.url).origin;
    await auth.api.sendVerificationEmail({
      body: {
        email: currentUser.email,
        callbackURL: `${origin}/hub`,
      },
      headers: c.req.raw.headers,
    });
    return c.json({
      ok: true,
      message: `Email verifikasi berhasil dikirim ke ${currentUser.email}. Cek Inbox atau folder Spam/Promosi.`,
    });
  } catch (err) {
    return c.json(
      {
        error: err instanceof Error ? err.message : 'Gagal mengirim email verifikasi via Brevo.',
      },
      502
    );
  }
});

app.get('/api/health', (c) => c.json({ status: 'ok', app: 'BelajarYuk' }));

// Public Site CMS Configuration (safe subset of app_settings)
app.get('/api/site-config', async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db.select().from(appSettings);
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return c.json({ config: mergeSiteConfig(map) });
});

// Feature routes
app.route('/api/programs', programsRoute);
app.route('/api/tryout', tryoutRoute);
app.route('/api/materials', materialsRoute);
app.route('/api/flashcards', flashcardsRoute);
app.route('/api/progress', progressRoute);
app.route('/api/commerce', commerceRoute);
app.route('/api/affiliate', affiliateRoute);
app.route('/api/admin', adminRoute);

app.onError((err, c) => {
  console.error('Unhandled worker error:', err);
  return c.json({ error: 'Terjadi kesalahan pada server. Silakan coba lagi.' }, 500);
});

export default app;
