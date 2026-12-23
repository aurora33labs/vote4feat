import { useState } from 'react';
import { authClient } from '../lib/auth-client';
import { actions } from 'astro:actions';
import { toast } from '../lib/toast';
import { t, type Lang } from '../i18n/translations';

interface Props {
  lang: Lang;
  passwordEnabled: boolean;
  magicLinkEnabled: boolean;
}

export default function RegisterForm({ lang, passwordEnabled, magicLinkEnabled }: Props) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const { error } = await authClient.signUp.email({ name, email, password });
    if (error) {
      setLoading(false);
      toast(error.message ?? t(lang, 'register.toastError'), 'error');
      return;
    }
    await actions.mergeGuestIdentity().catch(() => {});
    setLoading(false);
    window.location.href = '/';
  }

  if (!passwordEnabled) {
    return (
      <p className="text-sm text-muted-foreground">
        {t(lang, 'register.passwordDisabled')}{' '}
        {magicLinkEnabled ? (
          <>
            {t(lang, 'register.useMagicLinkPrefix')}{' '}
            <a className="text-primary hover:underline" href="/login">{t(lang, 'register.signInLink')}</a>{' '}
            {t(lang, 'register.useMagicLinkSuffix')}
          </>
        ) : (
          t(lang, 'register.contactAdmin')
        )}
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <label className="text-sm font-medium text-card-foreground">{t(lang, 'register.nameLabel')}</label>
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="field mt-1"
        />
      </div>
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
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="field mt-1"
        />
      </div>
      <button type="submit" disabled={loading} className="btn-primary w-full">
        {loading ? t(lang, 'register.creating') : t(lang, 'register.createAccount')}
      </button>
    </form>
  );
}
