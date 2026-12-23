import { useState } from 'react';
import { actions } from 'astro:actions';
import { toast } from '../lib/toast';
import { t, type Lang } from '../i18n/translations';

interface VotedFeature {
  id: string;
  title: string;
  toolName: string;
  status: 'open' | 'in_development' | 'done' | 'archived';
  votesCount: number;
}

interface VotedTool {
  id: string;
  title: string;
  status: 'existing' | 'suggested' | 'in_development';
  votesCount: number;
}

interface Props {
  lang: Lang;
  initialFeatures: VotedFeature[];
  initialTools: VotedTool[];
}

const featureStatusKey: Record<VotedFeature['status'], string> = {
  open: 'featureBoard.statusOpen',
  in_development: 'featureBoard.statusInDevelopment',
  done: 'featureBoard.statusDone',
  archived: 'featureBoard.statusArchived',
};

const toolStatusKey: Record<VotedTool['status'], string> = {
  suggested: 'admin.statusSuggested',
  in_development: 'admin.statusInDevelopment',
  existing: 'admin.statusExisting',
};

export default function MyVotesList({ lang, initialFeatures, initialTools }: Props) {
  const [features, setFeatures] = useState(initialFeatures);
  const [tools, setTools] = useState(initialTools);
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function unvoteFeature(id: string) {
    if (pendingId) return;
    setPendingId(id);
    const { error } = await actions.toggleFeatureVote({ featureId: id });
    setPendingId(null);
    if (error) {
      toast(error.message ?? t(lang, 'featureBoard.toastVoteError'), 'error');
      return;
    }
    setFeatures((prev) => prev.filter((f) => f.id !== id));
    toast(t(lang, 'myVotes.toastReclaimed'));
  }

  async function unvoteTool(id: string) {
    if (pendingId) return;
    setPendingId(id);
    const { error } = await actions.toggleToolVote({ toolId: id });
    setPendingId(null);
    if (error) {
      toast(error.message ?? t(lang, 'toolBoard.toastVoteError'), 'error');
      return;
    }
    setTools((prev) => prev.filter((t2) => t2.id !== id));
    toast(t(lang, 'myVotes.toastReclaimed'));
  }

  if (features.length === 0 && tools.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        {t(lang, 'myVotes.empty')}
      </p>
    );
  }

  return (
    <div className="space-y-8">
      {features.length > 0 && (
        <div>
          <h2 className="label-mono mb-3">{t(lang, 'myVotes.featuresHeading')}</h2>
          <ul className="space-y-3">
            {features.map((feature) => (
              <li key={feature.id} className="flex items-center justify-between gap-4 rounded-lg border border-border bg-card p-4">
                <div className="min-w-0">
                  <p className="font-medium text-card-foreground">{feature.title}</p>
                  <p className="label-mono mt-1">
                    {t(lang, 'myVotes.fromTool', { name: feature.toolName })} · {t(lang, featureStatusKey[feature.status])} ·{' '}
                    {t(lang, 'roadmap.votesCount', { count: feature.votesCount })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => unvoteFeature(feature.id)}
                  disabled={pendingId === feature.id}
                  className="btn-ghost shrink-0 !px-3 !py-1.5 text-xs"
                >
                  {t(lang, 'myVotes.unvote')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tools.length > 0 && (
        <div>
          <h2 className="label-mono mb-3">{t(lang, 'myVotes.toolsHeading')}</h2>
          <ul className="space-y-3">
            {tools.map((tool) => (
              <li key={tool.id} className="flex items-center justify-between gap-4 rounded-lg border border-border bg-card p-4">
                <div className="min-w-0">
                  <p className="font-medium text-card-foreground">{tool.title}</p>
                  <p className="label-mono mt-1">
                    {t(lang, toolStatusKey[tool.status])} · {t(lang, 'roadmap.votesCount', { count: tool.votesCount })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => unvoteTool(tool.id)}
                  disabled={pendingId === tool.id}
                  className="btn-ghost shrink-0 !px-3 !py-1.5 text-xs"
                >
                  {t(lang, 'myVotes.unvote')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
