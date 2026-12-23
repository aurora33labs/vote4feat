import { useEffect, useMemo, useState } from 'react';
import { actions } from 'astro:actions';
import { toast } from '../lib/toast';
import { t, type Lang } from '../i18n/translations';
import GuestNamePrompt from './GuestNamePrompt';
import BudgetPill from './BudgetPill';
import CommentThread from './CommentThread';
import { findSimilar } from '../lib/similarity';

interface ToolItem {
  id: string;
  name: string;
  description: string;
  status: 'suggested' | 'in_development';
  votesCount: number;
  userHasVoted: boolean;
  creatorName?: string | null;
}

interface Props {
  lang: Lang;
  budget: number;
  initialUsed: number;
  initialTools: ToolItem[];
  isLoggedIn: boolean;
  bypassEnabled: boolean;
  currentUserId?: string;
  isAdmin?: boolean;
}

export default function ToolVotingBoard({
  lang,
  budget,
  initialUsed,
  initialTools,
  isLoggedIn,
  bypassEnabled,
  currentUserId,
  isAdmin,
}: Props) {
  const [toolList, setToolList] = useState(initialTools);
  const [used, setUsed] = useState(initialUsed);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [errorId, setErrorId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    function onSearch(e: Event) {
      setQuery((e as CustomEvent<string>).detail);
    }
    document.addEventListener('v4f:search', onSearch);
    return () => document.removeEventListener('v4f:search', onSearch);
  }, []);

  const sorted = useMemo(
    () =>
      [...toolList]
        .filter((tool) => !query || tool.name.toLowerCase().includes(query))
        .sort((a, b) => b.votesCount - a.votesCount),
    [toolList, query],
  );
  const remaining = budget - used;
  const similarTool = useMemo(
    () => (name.trim().length >= 3 ? findSimilar(name, toolList, (item) => item.name) : null),
    [name, toolList],
  );

  function needsIdentity(): boolean {
    if (isLoggedIn) return false;
    if (bypassEnabled) {
      setShowGuestPrompt(true);
    } else {
      window.location.href = '/login?next=/suggestions';
    }
    return true;
  }

  async function handleVote(tool: ToolItem) {
    if (needsIdentity()) return;
    if (pendingId) return;
    if (!tool.userHasVoted && remaining <= 0) {
      toast(t(lang, 'toolBoard.toastBudgetExceeded', { budget }), 'error');
      return;
    }

    setPendingId(tool.id);
    const wasVoted = tool.userHasVoted;
    setToolList((prev) =>
      prev.map((item) =>
        item.id === tool.id ? { ...item, userHasVoted: !wasVoted, votesCount: item.votesCount + (wasVoted ? -1 : 1) } : item,
      ),
    );
    setUsed((prev) => prev + (wasVoted ? -1 : 1));

    const { error } = await actions.toggleToolVote({ toolId: tool.id });
    setPendingId(null);

    if (error) {
      setToolList((prev) =>
        prev.map((item) =>
          item.id === tool.id ? { ...item, userHasVoted: wasVoted, votesCount: item.votesCount + (wasVoted ? 1 : -1) } : item,
        ),
      );
      setUsed((prev) => prev + (wasVoted ? 1 : -1));
      toast(error.message ?? t(lang, 'toolBoard.toastVoteError'), 'error');
      setErrorId(tool.id);
      setTimeout(() => setErrorId(null), 400);
    }
  }

  async function handlePropose(e: React.FormEvent) {
    e.preventDefault();
    if (needsIdentity()) return;
    if (name.trim().length < 2 || description.trim().length < 3) {
      toast(t(lang, 'toolBoard.toastTooShort'), 'error');
      return;
    }
    setSubmitting(true);
    const { data, error } = await actions.proposeTool({ name, description });
    setSubmitting(false);

    if (error) {
      toast(error.message ?? t(lang, 'toolBoard.toastProposeError'), 'error');
      return;
    }

    setToolList((prev) => [
      ...prev,
      { id: data.id, name, description, status: 'suggested', votesCount: 0, userHasVoted: false },
    ]);
    setName('');
    setDescription('');
    setShowForm(false);
    toast(t(lang, 'toolBoard.toastProposeSuccess'));
  }

  return (
    <div className="space-y-6">
      {isLoggedIn ? (
        <BudgetPill lang={lang} remaining={remaining} budget={budget} />
      ) : (
        <p className="rounded-lg border border-dashed border-border px-4 py-2 text-sm text-muted-foreground">
          {t(lang, 'toolBoard.loginToVote')}
        </p>
      )}

      {showGuestPrompt && (
        <GuestNamePrompt
          lang={lang}
          onDone={() => window.location.reload()}
          onCancel={() => setShowGuestPrompt(false)}
        />
      )}

      <ul className="space-y-3">
        {sorted.length === 0 && (
          <li className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {t(lang, 'toolBoard.empty')}
          </li>
        )}
        {sorted.map((tool) => {
          const disabled = !tool.userHasVoted && remaining <= 0 && isLoggedIn;
          return (
            <li
              key={tool.id}
              id={`tool-${tool.id}`}
              className={`flex gap-4 rounded-lg border border-border bg-card p-4 ${errorId === tool.id ? 'vote-error-shake' : ''}`}
            >
              <div className="flex w-14 shrink-0 flex-col items-center self-start rounded-md border border-border px-2 py-1.5 font-mono text-sm font-medium text-muted-foreground">
                <span>▲</span>
                <span>{tool.votesCount}</span>
              </div>
              <div className="min-w-0 flex-1 self-center">
                <div className="flex items-center gap-2">
                  <h3 className="font-medium text-card-foreground">{tool.name}</h3>
                  {tool.status === 'in_development' && (
                    <span className="label-mono rounded-md border border-primary px-2 py-0.5 text-primary">
                      {t(lang, 'toolBoard.statusInDevelopment')}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{tool.description}</p>
                {tool.creatorName && (
                  <p className="label-mono mt-1">{t(lang, 'common.proposedBy', { name: tool.creatorName })}</p>
                )}
                <CommentThread
                  lang={lang}
                  entityType="tool"
                  entityId={tool.id}
                  isLoggedIn={isLoggedIn}
                  currentUserId={currentUserId}
                  isAdmin={isAdmin}
                />
              </div>
              <button
                type="button"
                onClick={() => handleVote(tool)}
                disabled={pendingId === tool.id || disabled}
                title={disabled ? t(lang, 'toolBoard.noVotesLeft') : undefined}
                aria-pressed={tool.userHasVoted}
                className={`flex aspect-square shrink-0 flex-col items-center justify-center rounded-md px-1 text-center text-xs font-medium leading-tight transition ${
                  tool.userHasVoted
                    ? 'bg-primary text-primary-foreground hover:bg-primary-hover'
                    : 'border border-border text-muted-foreground hover:border-input hover:text-foreground'
                } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
              >
                {tool.userHasVoted ? t(lang, 'toolBoard.voted') : t(lang, 'toolBoard.vote')}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="rounded-lg border border-border bg-card p-4">
        {!showForm ? (
          <button
            type="button"
            onClick={() => {
              if (needsIdentity()) return;
              setShowForm(true);
            }}
            className="text-sm font-medium text-primary hover:text-primary-hover"
          >
            {t(lang, 'toolBoard.proposeCta')}
          </button>
        ) : (
          <form onSubmit={handlePropose} className="space-y-3">
            <div>
              <label className="text-sm font-medium text-card-foreground">{t(lang, 'toolBoard.nameLabel')}</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                className="field mt-1"
                placeholder={t(lang, 'toolBoard.namePlaceholder')}
              />
              {similarTool && (
                <p className="label-mono mt-1.5">
                  {t(lang, 'toolBoard.similarWarning', { title: similarTool.name, count: similarTool.votesCount })}{' '}
                  <a href={`#tool-${similarTool.id}`} className="text-primary hover:underline">
                    {t(lang, 'toolBoard.similarLink')}
                  </a>
                </p>
              )}
            </div>
            <div>
              <label className="text-sm font-medium text-card-foreground">{t(lang, 'toolBoard.descriptionLabel')}</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={1000}
                rows={3}
                className="field mt-1"
                placeholder={t(lang, 'toolBoard.descriptionPlaceholder')}
              />
            </div>
            <div className="flex gap-2">
              <button type="submit" disabled={submitting} className="btn-primary">
                {submitting ? t(lang, 'common.sending') : t(lang, 'common.propose')}
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="btn-ghost">
                {t(lang, 'common.cancel')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
