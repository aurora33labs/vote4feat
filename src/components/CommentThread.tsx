import { useState } from 'react';
import { actions } from 'astro:actions';
import { toast } from '../lib/toast';
import { t, type Lang } from '../i18n/translations';

interface Comment {
  id: string;
  body: string;
  authorName: string;
  userId: string;
  createdAt: Date | string;
}

interface Props {
  lang: Lang;
  entityType: 'feature' | 'tool';
  entityId: string;
  isLoggedIn: boolean;
  currentUserId?: string;
  isAdmin?: boolean;
}

export default function CommentThread({ lang, entityType, entityId, isLoggedIn, currentUserId, isAdmin }: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [list, setList] = useState<Comment[] | null>(null);
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function toggle() {
    const willOpen = !open;
    setOpen(willOpen);
    if (willOpen && list === null) {
      setLoading(true);
      const { data } = await actions.listComments({ entityType, entityId });
      setLoading(false);
      setList(data ?? []);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (body.trim().length === 0) return;
    setSubmitting(true);
    const { data, error } = await actions.addComment({ entityType, entityId, body });
    setSubmitting(false);
    if (error || !data) {
      toast(error?.message ?? t(lang, 'comments.toastError'), 'error');
      return;
    }
    setList((prev) => [
      ...(prev ?? []),
      { id: data.id, body: body.trim(), authorName: data.authorName, userId: currentUserId ?? '', createdAt: new Date().toISOString() },
    ]);
    setBody('');
  }

  async function remove(id: string) {
    const { error } = await actions.deleteComment({ commentId: id });
    if (error) {
      toast(error.message ?? t(lang, 'comments.toastDeleteError'), 'error');
      return;
    }
    setList((prev) => (prev ?? []).filter((c) => c.id !== id));
  }

  return (
    <div className="mt-2">
      <button type="button" onClick={toggle} className="label-mono text-muted-foreground hover:text-foreground">
        💬{' '}
        {list === null
          ? t(lang, 'comments.toggle')
          : list.length === 0
            ? t(lang, 'comments.toggle')
            : t(lang, list.length === 1 ? 'comments.headingOne' : 'comments.heading', { count: list.length })}
      </button>

      {open && (
        <div className="mt-2 space-y-2 rounded-md border border-border bg-muted p-3">
          {loading && <p className="text-xs text-muted-foreground">…</p>}
          {!loading && list && list.length === 0 && (
            <p className="text-xs text-muted-foreground">{t(lang, 'comments.empty')}</p>
          )}
          {!loading && list && list.length > 0 && (
            <ul className="space-y-2">
              {list.map((c) => (
                <li key={c.id} className="text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-card-foreground">
                      <span className="font-medium">{c.authorName}</span>{' '}
                      <span className="text-muted-foreground">{c.body}</span>
                    </p>
                    {(c.userId === currentUserId || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => remove(c.id)}
                        className="shrink-0 text-xs text-destructive hover:underline"
                      >
                        {t(lang, 'comments.delete')}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {isLoggedIn ? (
            <form onSubmit={submit} className="flex gap-2">
              <input
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={1000}
                placeholder={t(lang, 'comments.placeholder')}
                className="field !h-8 flex-1 !py-1 text-sm"
              />
              <button type="submit" disabled={submitting} className="btn-primary !px-3 !py-1 text-xs">
                {t(lang, 'comments.submit')}
              </button>
            </form>
          ) : (
            <p className="text-xs text-muted-foreground">{t(lang, 'comments.loginToComment')}</p>
          )}
        </div>
      )}
    </div>
  );
}
