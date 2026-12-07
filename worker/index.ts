import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './env';
import { createAuth, getSessionUser } from './auth';
import { getDb } from './db';
import { getUserAccessSummary } from './lib/helpers';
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

// Better Auth handler
app.all('/api/auth/*', async (c) => {
  const auth = createAuth(c.env, c.req.url);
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

app.get('/api/health', (c) => c.json({ status: 'ok', app: 'BelajarYuk' }));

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
