import { useMemo, useState } from 'react';
import { actions } from 'astro:actions';
import { toast } from '../lib/toast';
import { t, type Lang } from '../i18n/translations';
import GuestNamePrompt from './GuestNamePrompt';
import BudgetPill from './BudgetPill';
import CommentThread from './CommentThread';
import { findSimilar } from '../lib/similarity';

interface FeatureItem {
  id: string;
  title: string;
  description: string;
  status: 'open' | 'in_development' | 'done' | 'archived';
  votesCount: number;
  userHasVoted: boolean;
  creatorName?: string | null;
}

interface Props {
  lang: Lang;
  toolId: string;
  budget: number;
  initialUsed: number;
  initialFeatures: FeatureItem[];
  isLoggedIn: boolean;
  bypassEnabled: boolean;
  currentUserId?: string;
  isAdmin?: boolean;
}

export default function FeatureVotingBoard({
  lang,
  toolId,
  budget,
  initialUsed,
  initialFeatures,
  isLoggedIn,
  bypassEnabled,
  currentUserId,
  isAdmin,
}: Props) {
  const [featureList, setFeatureList] = useState(initialFeatures);
  const [used, setUsed] = useState(initialUsed);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [errorId, setErrorId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const openFeatures = useMemo(
    () =>
      featureList
        .filter((f) => f.status === 'open' || f.status === 'in_development')
        .sort((a, b) => b.votesCount - a.votesCount),
    [featureList],
  );
  const closedFeatures = useMemo(
    () =>
      featureList
        .filter((f) => f.status === 'done' || f.status === 'archived')
        .sort((a, b) => b.votesCount - a.votesCount),
    [featureList],
  );
  const remaining = budget - used;
  const similarFeature = useMemo(
    () => (title.trim().length >= 3 ? findSimilar(title, featureList, (f) => f.title) : null),
    [title, featureList],
  );

  function needsIdentity(): boolean {
    if (isLoggedIn) return false;
    if (bypassEnabled) {
      setShowGuestPrompt(true);
    } else {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    }
    return true;
  }

  async function handleVote(feature: FeatureItem) {
    if (needsIdentity()) return;
    if (pendingId) return;
    if (!feature.userHasVoted && remaining <= 0) {
      toast(t(lang, 'featureBoard.toastBudgetExceeded', { budget }), 'error');
      return;
    }

    setPendingId(feature.id);
    const wasVoted = feature.userHasVoted;
    setFeatureList((prev) =>
      prev.map((f) =>
        f.id === feature.id
          ? { ...f, userHasVoted: !wasVoted, votesCount: f.votesCount + (wasVoted ? -1 : 1) }
          : f,
      ),
    );
    setUsed((prev) => prev + (wasVoted ? -1 : 1));

    const { error } = await actions.toggleFeatureVote({ featureId: feature.id });
    setPendingId(null);

    if (error) {
      setFeatureList((prev) =>
        prev.map((f) =>
          f.id === feature.id
            ? { ...f, userHasVoted: wasVoted, votesCount: f.votesCount + (wasVoted ? 1 : -1) }
            : f,
        ),
      );
      setUsed((prev) => prev + (wasVoted ? 1 : -1));
      toast(error.message ?? t(lang, 'featureBoard.toastVoteError'), 'error');
      setErrorId(feature.id);
      setTimeout(() => setErrorId(null), 400);
    }
  }

  async function handlePropose(e: React.FormEvent) {
    e.preventDefault();
    if (needsIdentity()) return;
    if (title.trim().length < 3 || description.trim().length < 3) {
      toast(t(lang, 'featureBoard.toastTooShort'), 'error');
      return;
    }
    setSubmitting(true);
    const { data, error } = await actions.proposeFeature({ toolId, title, description });
    setSubmitting(false);

    if (error) {
      toast(error.message ?? t(lang, 'featureBoard.toastProposeError'), 'error');
      return;
    }

    setFeatureList((prev) => [
      ...prev,
      { id: data.id, title, description, status: 'open', votesCount: 0, userHasVoted: false },
    ]);
    setTitle('');
    setDescription('');
    setShowForm(false);
    toast(t(lang, 'featureBoard.toastProposeSuccess'));
  }

  function FeatureCard({ feature }: { feature: FeatureItem }) {
    const closed = feature.status === 'done' || feature.status === 'archived';
    const disabled = !closed && !feature.userHasVoted && remaining <= 0 && isLoggedIn;
    return (
      <li
        id={`feature-${feature.id}`}
        className={`flex gap-4 rounded-lg border border-border bg-card p-4 ${closed ? 'opacity-60' : ''} ${
          feature.status === 'archived' ? 'hatch' : ''
        } ${errorId === feature.id ? 'vote-error-shake' : ''}`}
      >
        <div className="flex w-14 shrink-0 flex-col items-center self-start rounded-md border border-border px-2 py-1.5 font-mono text-sm font-medium text-muted-foreground">
          <span>▲</span>
          <span>{feature.votesCount}</span>
        </div>
        <div className="min-w-0 flex-1 self-center">
          <div className="flex items-center gap-2">
            <h3 className={`font-medium text-card-foreground ${closed ? 'line-through' : ''}`}>{feature.title}</h3>
            {feature.status === 'in_development' && (
              <span className="label-mono rounded-md border border-primary px-2 py-0.5 text-primary">
                {t(lang, 'featureBoard.statusInDevelopment')}
              </span>
            )}
            {feature.status === 'done' && (
              <span className="label-mono rounded-md border border-border px-2 py-0.5">{t(lang, 'featureBoard.statusDone')}</span>
            )}
            {feature.status === 'archived' && (
              <span className="label-mono rounded-md border border-border px-2 py-0.5">{t(lang, 'featureBoard.statusArchived')}</span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{feature.description}</p>
          {feature.creatorName && (
            <p className="label-mono mt-1">{t(lang, 'common.proposedBy', { name: feature.creatorName })}</p>
          )}
          <CommentThread
            lang={lang}
            entityType="feature"
            entityId={feature.id}
            isLoggedIn={isLoggedIn}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
          />
        </div>
        {closed ? (
          feature.userHasVoted && (
            <button
              type="button"
              onClick={() => handleVote(feature)}
              disabled={pendingId === feature.id}
              title={t(lang, 'featureBoard.reclaimVote')}
              className="btn-ghost shrink-0 self-center !px-3 !py-1.5 text-xs"
            >
              {t(lang, 'myVotes.unvote')}
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={() => handleVote(feature)}
            disabled={pendingId === feature.id || disabled}
            title={disabled ? t(lang, 'featureBoard.noVotesLeft') : undefined}
            aria-pressed={feature.userHasVoted}
            className={`flex aspect-square shrink-0 flex-col items-center justify-center rounded-md px-1 text-center text-xs font-medium leading-tight transition ${
              feature.userHasVoted
                ? 'bg-primary text-primary-foreground hover:bg-primary-hover'
                : 'border border-border text-muted-foreground hover:border-input hover:text-foreground'
            } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
          >
            {feature.userHasVoted ? t(lang, 'featureBoard.voted') : t(lang, 'featureBoard.vote')}
          </button>
        )}
      </li>
    );
  }

  return (
    <div className="space-y-6">
      {isLoggedIn ? (
        <BudgetPill lang={lang} remaining={remaining} budget={budget} />
      ) : (
        <p className="rounded-lg border border-dashed border-border px-4 py-2 text-sm text-muted-foreground">
          {t(lang, 'featureBoard.loginToVote')}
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
        {openFeatures.length === 0 && (
          <li className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {t(lang, 'featureBoard.empty')}
          </li>
        )}
        {openFeatures.map((feature) => (
          <FeatureCard key={feature.id} feature={feature} />
        ))}
      </ul>

      {closedFeatures.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowClosed((v) => !v)}
            className="label-mono text-muted-foreground hover:text-foreground"
          >
            {showClosed
              ? t(lang, 'featureBoard.hideCompletedArchived')
              : t(lang, 'featureBoard.showCompletedArchived', { count: closedFeatures.length })}
          </button>
          {showClosed && (
            <ul className="mt-3 space-y-3">
              {closedFeatures.map((feature) => (
                <FeatureCard key={feature.id} feature={feature} />
              ))}
            </ul>
          )}
        </div>
      )}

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
            {t(lang, 'featureBoard.proposeCta')}
          </button>
        ) : (
          <form onSubmit={handlePropose} className="space-y-3">
            <div>
              <label className="text-sm font-medium text-card-foreground">{t(lang, 'featureBoard.titleLabel')}</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                className="field mt-1"
                placeholder={t(lang, 'featureBoard.titlePlaceholder')}
              />
              {similarFeature && (
                <p className="label-mono mt-1.5">
                  {t(lang, 'featureBoard.similarWarning', { title: similarFeature.title, count: similarFeature.votesCount })}{' '}
                  <a href={`#feature-${similarFeature.id}`} className="text-primary hover:underline">
                    {t(lang, 'featureBoard.similarLink')}
                  </a>
                </p>
              )}
            </div>
            <div>
              <label className="text-sm font-medium text-card-foreground">{t(lang, 'featureBoard.descriptionLabel')}</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={1000}
                rows={3}
                className="field mt-1"
                placeholder={t(lang, 'featureBoard.descriptionPlaceholder')}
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
