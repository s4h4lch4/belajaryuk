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

app.use('/api/*', cors({ origin: (origin) => origin || '*', credentials: true }));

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

export default app;
