import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { magicLink } from 'better-auth/plugins';
import { createAuthMiddleware, APIError } from 'better-auth/api';
import { Resend } from 'resend';
import { eq, sql } from 'drizzle-orm';
import { db } from '../db';
import { appSettings, user, session, account, verification } from '../db/schema';
import { t, parseLangFromCookieHeader } from '../i18n/translations';

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const emailFrom = process.env.EMAIL_FROM ?? 'VOTE4FEATURES <onboarding@resend.dev>';

async function getSettings() {
  const [row] = await db.select().from(appSettings).limit(1);
  return (
    row ?? {
      authPasswordEnabled: true,
      authMagicLinkEnabled: false,
      authDomainRestrictEnabled: false,
      allowedDomains: [] as string[],
    }
  );
}

function emailDomainAllowed(email: string, allowedDomains: string[]) {
  const domain = email.split('@')[1]?.toLowerCase();
  return !!domain && allowedDomains.some((d) => d.toLowerCase() === domain);
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user, session, account, verification },
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  emailAndPassword: {
    enabled: true,
  },
  user: {
    additionalFields: {
      role: {
        type: ['super_admin', 'admin', 'user'],
        required: false,
        defaultValue: 'user',
        input: false,
      },
    },
  },
  plugins: [
    magicLink({
      sendMagicLink: async ({ email, url }, ctx) => {
        const lang = parseLangFromCookieHeader(ctx?.headers?.get('cookie'));
        if (!resend) {
          console.warn(`[magic-link] RESEND_API_KEY not set. Link for ${email}: ${url}`);
          return;
        }
        await resend.emails.send({
          from: emailFrom,
          to: email,
          subject: t(lang, 'authErrors.magicLinkSubject'),
          html: `<p>${t(lang, 'authErrors.magicLinkBody')}</p><p><a href="${url}">${url}</a></p>`,
        });
      },
    }),
  ],
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const gatedPaths = ['/sign-up/email', '/sign-in/email', '/sign-in/magic-link'];
      if (!gatedPaths.includes(ctx.path)) {
        return;
      }

      const settings = await getSettings();
      const lang = parseLangFromCookieHeader(ctx.headers?.get('cookie'));

      if (ctx.path === '/sign-up/email' && !settings.authPasswordEnabled) {
        throw new APIError('BAD_REQUEST', {
          message: t(lang, 'authErrors.passwordSignupDisabled'),
        });
      }
      if (ctx.path === '/sign-in/email' && !settings.authPasswordEnabled) {
        throw new APIError('BAD_REQUEST', {
          message: t(lang, 'authErrors.passwordSigninDisabled'),
        });
      }
      if (ctx.path === '/sign-in/magic-link' && !settings.authMagicLinkEnabled) {
        throw new APIError('BAD_REQUEST', {
          message: t(lang, 'authErrors.magicLinkDisabled'),
        });
      }

      const domainGatedPaths = ['/sign-up/email', '/sign-in/magic-link'];
      if (
        domainGatedPaths.includes(ctx.path) &&
        settings.authDomainRestrictEnabled &&
        ctx.body?.email
      ) {
        if (!emailDomainAllowed(ctx.body.email, settings.allowedDomains)) {
          throw new APIError('BAD_REQUEST', {
            message: t(lang, 'authErrors.domainNotAllowed'),
          });
        }
      }
    }),
  },
  databaseHooks: {
    user: {
      create: {
        after: async (createdUser) => {
          const superAdminEmail = process.env.SUPER_ADMIN_EMAIL?.toLowerCase();
          const [{ count }] = await db
            .select({ count: sql<number>`count(*)::int` })
            .from(user);
          const isFirstUser = count === 1;
          const isSeedSuperAdmin = superAdminEmail && createdUser.email.toLowerCase() === superAdminEmail;
          if (isFirstUser || isSeedSuperAdmin) {
            await db.update(user).set({ role: 'super_admin' }).where(eq(user.id, createdUser.id));
          }
        },
      },
    },
  },
});
