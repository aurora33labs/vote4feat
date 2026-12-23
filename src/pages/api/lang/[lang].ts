import type { APIRoute } from 'astro';
import { parseLang } from '../../../i18n/translations';
import { safeRedirectPath } from '../../../lib/safe-redirect';

export const prerender = false;

function sameOriginRefererPath(referer: string | null, currentOrigin: string): string | null {
  if (!referer) return null;
  try {
    const refererUrl = new URL(referer);
    if (refererUrl.origin !== currentOrigin) return null;
    return `${refererUrl.pathname}${refererUrl.search}`;
  } catch {
    return null;
  }
}

export const GET: APIRoute = ({ params, url, cookies, request, redirect }) => {
  const lang = parseLang(params.lang);
  cookies.set('lang', lang, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });

  const target = url.searchParams.get('r');
  const refererPath = sameOriginRefererPath(request.headers.get('referer'), url.origin);
  const fallback = refererPath ? safeRedirectPath(refererPath) : '/';
  return redirect(target ? safeRedirectPath(target, fallback) : fallback);
};
