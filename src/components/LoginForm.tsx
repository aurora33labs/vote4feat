import { useState } from 'react';
import { authClient } from '../lib/auth-client';
import { toast } from '../lib/toast';
import { t, type Lang } from '../i18n/translations';
import { safeRedirectPath } from '../lib/safe-redirect';

interface Props {
  lang: Lang;
  passwordEnabled: boolean;
  magicLinkEnabled: boolean;
  next: string;
}

export default function LoginForm({ lang, passwordEnabled, magicLinkEnabled, next }: Props) {
  const safeNext = safeRedirectPath(next);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loadingPassword, setLoadingPassword] = useState(false);
  const [loadingMagic, setLoadingMagic] = useState(false);
  const [magicSent, setMagicSent] = useState(false);

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoadingPassword(true);
    const { error } = await authClient.signIn.email({ email, password });
    setLoadingPassword(false);
    if (error) {
      toast(error.message ?? t(lang, 'login.toastLoginError'), 'error');
      return;
    }
    window.location.href = safeNext;
  }

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setLoadingMagic(true);
    const { error } = await authClient.signIn.magicLink({ email, callbackURL: safeNext });
    setLoadingMagic(false);
    if (error) {
      toast(error.message ?? t(lang, 'login.toastMagicError'), 'error');
      return;
    }
    setMagicSent(true);
  }

  if (!passwordEnabled && !magicLinkEnabled) {
    return (
      <p className="text-sm text-muted-foreground">
        {t(lang, 'login.disabled')}
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {passwordEnabled && (
        <form onSubmit={handlePasswordLogin} className="space-y-3">
          <div>
            <label className="text-sm font-medium text-card-foreground">{t(lang, 'login.emailLabel')}</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field mt-1"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-card-foreground">{t(lang, 'login.passwordLabel')}</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field mt-1"
            />
          </div>
          <button type="submit" disabled={loadingPassword} className="btn-primary w-full">
            {loadingPassword ? t(lang, 'login.signingIn') : t(lang, 'login.signIn')}
          </button>
        </form>
      )}

      {passwordEnabled && magicLinkEnabled && (
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-px flex-1 bg-border" />
          {t(lang, 'login.or')}
          <div className="h-px flex-1 bg-border" />
        </div>
      )}

      {magicLinkEnabled &&
        (magicSent ? (
          <p className="rounded-md border border-border bg-card px-3 py-2 text-sm text-card-foreground">
            {t(lang, 'login.magicSent')}
          </p>
        ) : (
          <form onSubmit={handleMagicLink} className="space-y-3">
            {!passwordEnabled && (
              <div>
                <label className="text-sm font-medium text-card-foreground">{t(lang, 'login.emailLabel')}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="field mt-1"
                />
              </div>
            )}
            <button type="submit" disabled={loadingMagic || !email} className="btn-ghost w-full text-primary">
              {loadingMagic ? t(lang, 'common.sending') : t(lang, 'login.sendMagicLink')}
            </button>
          </form>
        ))}
    </div>
  );
}
