import { defineMiddleware } from 'astro:middleware';
import { eq } from 'drizzle-orm';
import { auth } from './lib/auth';
import { parseLang } from './i18n/translations';
import { db } from './db';
import { appSettings, user as userTable } from './db/schema';

export const onRequest = defineMiddleware(async (context, next) => {
  const authedSession = await auth.api.getSession({
    headers: context.request.headers,
  });

  context.locals.user = authedSession?.user ?? null;
  context.locals.session = authedSession?.session ?? null;
  context.locals.lang = parseLang(context.cookies.get('lang')?.value);

  if (!context.locals.user) {
    const guestId = context.cookies.get('guest_id')?.value;
    if (guestId) {
      const [settings] = await db.select().from(appSettings).limit(1);
      if (settings?.bypassAuthEnabled) {
        const [guest] = await db
          .select()
          .from(userTable)
          .where(eq(userTable.id, guestId))
          .limit(1);
        if (guest?.isGuest) {
          context.locals.user = guest;
        }
      }
    }
  }

  if (context.url.pathname.startsWith('/admin')) {
    const role = (context.locals.user as { role?: string } | null)?.role;
    if (!context.locals.user) {
      return context.redirect(`/login?next=${encodeURIComponent(context.url.pathname)}`);
    }
    if (role !== 'admin' && role !== 'super_admin') {
      return context.redirect('/');
    }
  }

  return next();
});
