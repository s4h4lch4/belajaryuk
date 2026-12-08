import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { eq } from 'drizzle-orm';
import type { Env } from './env';
import { getDb } from './db';
import * as schema from './db/schema';
import { sendPasswordResetEmailBrevo, sendVerificationEmailBrevo } from './lib/email';

export function createAuth(
  env: Env,
  requestUrl?: string,
  waitUntil?: (promise: Promise<unknown>) => void
) {
  const db = getDb(env.DB);
  const baseURL = env.BETTER_AUTH_URL || (requestUrl ? new URL(requestUrl).origin : 'http://localhost:5173');

  const socialProviders: Record<string, { clientId: string; clientSecret: string }> = {};
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    socialProviders.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    };
  }

  return betterAuth({
    secret: env.BETTER_AUTH_SECRET || 'belajaryuk-dev-secret-please-override-32chars',
    baseURL,
    basePath: '/api/auth',
    rateLimit: {
      enabled: true,
      window: 60,
      max: 20,
    },
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
      requireEmailVerification: false,
      sendResetPassword: async ({ user: targetUser, url }) => {
        if (!env.BREVO_API_KEY) return;
        const fromEmail = env.EMAIL_FROM || env.ADMIN_EMAIL || 'noreply@belajaryuk.com';
        const fromName = env.EMAIL_FROM_NAME || 'BelajarYuk';
        const sendPromise = sendPasswordResetEmailBrevo({
          apiKey: env.BREVO_API_KEY,
          fromEmail,
          fromName,
          toEmail: targetUser.email,
          toName: targetUser.name,
          resetUrl: url,
        });
        if (waitUntil) {
          waitUntil(sendPromise.catch(() => {}));
        }
        await sendPromise;
      },
    },
    emailVerification: {
      sendOnSignUp: Boolean(env.BREVO_API_KEY),
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user: targetUser, url }) => {
        if (!env.BREVO_API_KEY) return;
        const fromEmail = env.EMAIL_FROM || env.ADMIN_EMAIL || 'noreply@belajaryuk.com';
        const fromName = env.EMAIL_FROM_NAME || 'BelajarYuk';
        const sendPromise = sendVerificationEmailBrevo({
          apiKey: env.BREVO_API_KEY,
          fromEmail,
          fromName,
          toEmail: targetUser.email,
          toName: targetUser.name,
          verificationUrl: url,
        });
        if (waitUntil) {
          waitUntil(sendPromise.catch(() => {}));
        }
        await sendPromise;
      },
    },
    socialProviders,
    user: {
      additionalFields: {
        role: {
          type: 'string',
          defaultValue: 'user',
          input: false,
        },
        streakCount: {
          type: 'number',
          defaultValue: 0,
          input: false,
        },
        lastActiveDate: {
          type: 'string',
          required: false,
          input: false,
        },
        referredByCode: {
          type: 'string',
          required: false,
          input: true,
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (createdUser) => {
            const adminEmail = (env.ADMIN_EMAIL || 'admin@belajaryuk.com').toLowerCase();
            if (createdUser.email.toLowerCase() === adminEmail) {
              await db
                .update(schema.user)
                .set({ role: 'super_admin', emailVerified: true })
                .where(eq(schema.user.id, createdUser.id));
            }
          },
        },
      },
    },
  });
}

export async function getSessionUser(env: Env, request: Request) {
  const auth = createAuth(env, request.url);
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) return null;

  const db = getDb(env.DB);
  const [dbUser] = await db
    .select()
    .from(schema.user)
    .where(eq(schema.user.id, session.user.id))
    .limit(1);

  return dbUser || null;
}
