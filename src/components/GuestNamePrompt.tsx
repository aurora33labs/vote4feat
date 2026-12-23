import { useState } from 'react';
import { actions } from 'astro:actions';
import { toast } from '../lib/toast';
import { t, type Lang } from '../i18n/translations';

interface Props {
  lang: Lang;
  onDone: () => void;
  onCancel: () => void;
}

export default function GuestNamePrompt({ lang, onDone, onCancel }: Props) {
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast(t(lang, 'guestPrompt.toastTooShort'), 'error');
      return;
    }
    setSubmitting(true);
    const { error } = await actions.createGuestIdentity({ name: name.trim() });
    setSubmitting(false);
    if (error) {
      toast(error.message ?? t(lang, 'guestPrompt.toastError'), 'error');
      return;
    }
    onDone();
  }

  return (
    <div className="rounded-lg border border-primary/60 bg-card p-4">
      <p className="text-sm font-medium text-card-foreground">{t(lang, 'guestPrompt.title')}</p>
      <p className="mt-1 text-sm text-muted-foreground">{t(lang, 'guestPrompt.subtitle')}</p>
      <form onSubmit={handleSubmit} className="mt-3 flex flex-wrap gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          autoFocus
          className="field min-w-[10rem] flex-1"
          placeholder={t(lang, 'guestPrompt.placeholder')}
        />
        <button type="submit" disabled={submitting} className="btn-primary">
          {submitting ? t(lang, 'common.sending') : t(lang, 'guestPrompt.confirm')}
        </button>
        <button type="button" onClick={onCancel} className="btn-ghost">
          {t(lang, 'common.cancel')}
        </button>
      </form>
    </div>
  );
}
