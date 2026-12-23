import { useEffect, useMemo, useState } from 'react';
import { actions } from 'astro:actions';
import { toast } from '../lib/toast';
import { t, type Lang } from '../i18n/translations';

type Difficulty = 'simple' | 'media' | 'compleja';

interface FeatureRow {
  id: string;
  title: string;
  status: 'open' | 'in_development' | 'done' | 'archived';
  difficulty: Difficulty | null;
  progressNote: string | null;
  votesCount: number;
}

interface ToolRow {
  id: string;
  name: string;
  description: string;
  status: 'existing' | 'suggested' | 'in_development';
  difficulty: Difficulty | null;
  progressNote: string | null;
  votesCount: number;
  features: FeatureRow[];
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: 'super_admin' | 'admin' | 'user';
  isGuest: boolean;
}

interface Settings {
  authPasswordEnabled: boolean;
  authMagicLinkEnabled: boolean;
  authDomainRestrictEnabled: boolean;
  bypassAuthEnabled: boolean;
  allowedDomains: string[];
  featureVoteBudget: number;
  toolVoteBudget: number;
}

interface Props {
  lang: Lang;
  role: 'admin' | 'super_admin';
  settings: Settings;
  initialTools: ToolRow[];
  initialUsers: UserRow[];
  currentUserId: string;
  resendConfigured: boolean;
}

function StatusChip({ status, lang }: { status: ToolRow['status']; lang: Lang }) {
  if (status === 'in_development') {
    return (
      <span className="label-mono rounded-md border border-primary px-2 py-0.5 text-primary">
        {t(lang, 'admin.statusInDevelopment')}
      </span>
    );
  }
  return (
    <span
      className={`label-mono rounded-md border border-border px-2 py-0.5 ${
        status === 'suggested' ? 'hatch' : ''
      }`}
    >
      {status === 'existing' ? t(lang, 'admin.statusExisting') : t(lang, 'admin.statusSuggested')}
    </span>
  );
}

function DifficultySelect({
  value,
  onChange,
  lang,
}: {
  value: Difficulty | null;
  onChange: (value: Difficulty | null) => void;
  lang: Lang;
}) {
  return (
    <select
      value={value ?? ''}
      onChange={(e) => onChange((e.target.value || null) as Difficulty | null)}
      className="rounded-md border border-border bg-muted px-2 py-1 text-xs text-foreground"
      aria-label={t(lang, 'admin.difficultyLabel')}
    >
      <option value="">{t(lang, 'admin.difficultyNone')}</option>
      <option value="simple">{t(lang, 'admin.difficultySimple')}</option>
      <option value="media">{t(lang, 'admin.difficultyMedia')}</option>
      <option value="compleja">{t(lang, 'admin.difficultyCompleja')}</option>
    </select>
  );
}

function matchesQuery(tool: ToolRow, query: string): boolean {
  if (!query) return true;
  if (tool.name.toLowerCase().includes(query)) return true;
  return tool.features.some((f) => f.title.toLowerCase().includes(query));
}

export default function AdminPanel({ lang, role, settings, initialTools, initialUsers, currentUserId, resendConfigured }: Props) {
  const isSuperAdmin = role === 'super_admin';

  const [form, setForm] = useState(settings);
  const [savingSettings, setSavingSettings] = useState(false);

  const [toolRows, setToolRows] = useState(initialTools);
  const [newToolName, setNewToolName] = useState('');
  const [newToolDescription, setNewToolDescription] = useState('');
  const [creatingTool, setCreatingTool] = useState(false);

  const [userRows, setUserRows] = useState(initialUsers);
  const [purging, setPurging] = useState(false);
  const [roleConfirm, setRoleConfirm] = useState<{ userId: string; role: UserRow['role'] } | null>(null);

  const [deleteToolConfirm, setDeleteToolConfirm] = useState<string | null>(null);
  const [deleteFeatureConfirm, setDeleteFeatureConfirm] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [selectedFeatureIds, setSelectedFeatureIds] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<FeatureRow['status']>('archived');
  const [bulkApplying, setBulkApplying] = useState(false);

  useEffect(() => {
    function onSearch(e: Event) {
      setQuery((e as CustomEvent<string>).detail);
    }
    document.addEventListener('v4f:search', onSearch);
    return () => document.removeEventListener('v4f:search', onSearch);
  }, []);

  const filteredToolRows = useMemo(() => toolRows.filter((tool) => matchesQuery(tool, query)), [toolRows, query]);

  const guestCount = userRows.filter((u) => u.isGuest).length;
  const inDevelopmentCount =
    toolRows.filter((tool) => tool.status === 'in_development').length +
    toolRows.reduce((sum, tool) => sum + tool.features.filter((f) => f.status === 'in_development').length, 0);

  function toggleFeatureSelected(featureId: string) {
    setSelectedFeatureIds((prev) => {
      const next = new Set(prev);
      if (next.has(featureId)) next.delete(featureId);
      else next.add(featureId);
      return next;
    });
  }

  async function applyBulkStatus() {
    if (selectedFeatureIds.size === 0) return;
    setBulkApplying(true);
    const featureIds = [...selectedFeatureIds];
    const { error } = await actions.admin.bulkSetFeatureStatus({ featureIds, status: bulkStatus });
    setBulkApplying(false);
    if (error) {
      toast(error.message ?? t(lang, 'admin.toastDeleteError'), 'error');
      return;
    }
    setToolRows((prev) =>
      prev.map((row) => ({
        ...row,
        features: row.features.map((f) => (featureIds.includes(f.id) ? { ...f, status: bulkStatus } : f)),
      })),
    );
    setSelectedFeatureIds(new Set());
    toast(t(lang, 'admin.toastBulkUpdated', { count: featureIds.length }));
  }

  async function purgeGuests() {
    if (!window.confirm(t(lang, 'admin.confirmPurgeGuests'))) return;
    setPurging(true);
    const { error } = await actions.admin.purgeGuests();
    setPurging(false);
    if (error) {
      toast(error.message ?? t(lang, 'admin.toastDeleteError'), 'error');
      return;
    }
    setUserRows((prev) => prev.filter((u) => !u.isGuest));
    toast(t(lang, 'admin.toastGuestsPurged'));
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    const { error } = await actions.admin.updateSettings({
      ...form,
      allowedDomains: form.allowedDomains.filter((d) => d.trim().length > 0),
    });
    setSavingSettings(false);
    if (error) {
      toast(error.message ?? t(lang, 'admin.toastSettingsError'), 'error');
      return;
    }
    toast(t(lang, 'admin.toastSettingsSaved'));
  }

  async function createTool(e: React.FormEvent) {
    e.preventDefault();
    if (newToolName.trim().length < 2 || newToolDescription.trim().length < 3) {
      toast(t(lang, 'admin.toastToolTooShort'), 'error');
      return;
    }
    setCreatingTool(true);
    const { data, error } = await actions.admin.createTool({
      name: newToolName,
      description: newToolDescription,
    });
    setCreatingTool(false);
    if (error) {
      toast(error.message ?? t(lang, 'admin.toastCreateToolError'), 'error');
      return;
    }
    setToolRows((prev) => [
      ...prev,
      {
        id: data.id,
        name: newToolName,
        description: newToolDescription,
        status: 'existing',
        difficulty: null,
        progressNote: null,
        votesCount: 0,
        features: [],
      },
    ]);
    setNewToolName('');
    setNewToolDescription('');
    toast(t(lang, 'admin.toastToolCreated'));
  }

  async function deleteTool(toolId: string) {
    const { error } = await actions.admin.deleteTool({ toolId });
    setDeleteToolConfirm(null);
    if (error) {
      toast(error.message ?? t(lang, 'admin.toastDeleteError'), 'error');
      return;
    }
    setToolRows((prev) => prev.filter((row) => row.id !== toolId));
    toast(t(lang, 'admin.toastToolDeleted'));
  }

  async function setToolStage(toolId: string, status: ToolRow['status']) {
    const { error } =
      status === 'existing'
        ? await actions.admin.promoteTool({ toolId })
        : await actions.admin.setToolStage({ toolId, status });
    if (error) {
      toast(error.message ?? t(lang, 'admin.toastDeleteError'), 'error');
      return;
    }
    setToolRows((prev) => prev.map((row) => (row.id === toolId ? { ...row, status } : row)));
    toast(status === 'existing' ? t(lang, 'admin.toastToolPromoted') : t(lang, 'admin.toastToolStageUpdated'));
  }

  async function setToolDifficulty(toolId: string, difficulty: Difficulty | null) {
    const { error } = await actions.admin.setToolDifficulty({ toolId, difficulty });
    if (error) {
      toast(error.message ?? t(lang, 'admin.toastDeleteError'), 'error');
      return;
    }
    setToolRows((prev) => prev.map((row) => (row.id === toolId ? { ...row, difficulty } : row)));
    toast(t(lang, 'admin.toastDifficultyUpdated'));
  }

  async function setToolNote(toolId: string, progressNote: string) {
    const { error } = await actions.admin.setToolNote({ toolId, progressNote: progressNote || null });
    if (error) {
      toast(error.message ?? t(lang, 'admin.toastDeleteError'), 'error');
      return;
    }
    setToolRows((prev) => prev.map((row) => (row.id === toolId ? { ...row, progressNote: progressNote || null } : row)));
  }

  async function setFeatureDifficulty(toolId: string, featureId: string, difficulty: Difficulty | null) {
    const { error } = await actions.admin.setFeatureDifficulty({ featureId, difficulty });
    if (error) {
      toast(error.message ?? t(lang, 'admin.toastDeleteError'), 'error');
      return;
    }
    setToolRows((prev) =>
      prev.map((row) =>
        row.id === toolId
          ? { ...row, features: row.features.map((f) => (f.id === featureId ? { ...f, difficulty } : f)) }
          : row,
      ),
    );
    toast(t(lang, 'admin.toastDifficultyUpdated'));
  }

  async function setFeatureNote(toolId: string, featureId: string, progressNote: string) {
    const { error } = await actions.admin.setFeatureNote({ featureId, progressNote: progressNote || null });
    if (error) {
      toast(error.message ?? t(lang, 'admin.toastDeleteError'), 'error');
      return;
    }
    setToolRows((prev) =>
      prev.map((row) =>
        row.id === toolId
          ? {
              ...row,
              features: row.features.map((f) => (f.id === featureId ? { ...f, progressNote: progressNote || null } : f)),
            }
          : row,
      ),
    );
  }

  async function deleteFeature(toolId: string, featureId: string) {
    const { error } = await actions.admin.deleteFeature({ featureId });
    setDeleteFeatureConfirm(null);
    if (error) {
      toast(error.message ?? t(lang, 'admin.toastDeleteError'), 'error');
      return;
    }
    setToolRows((prev) =>
      prev.map((row) => (row.id === toolId ? { ...row, features: row.features.filter((f) => f.id !== featureId) } : row)),
    );
    setSelectedFeatureIds((prev) => {
      const next = new Set(prev);
      next.delete(featureId);
      return next;
    });
    toast(t(lang, 'admin.toastFeatureDeleted'));
  }

  async function changeFeatureStatus(toolId: string, featureId: string, status: FeatureRow['status']) {
    const { error } = await actions.admin.setFeatureStatus({ featureId, status });
    if (error) {
      toast(error.message ?? t(lang, 'admin.toastDeleteError'), 'error');
      return;
    }
    setToolRows((prev) =>
      prev.map((row) =>
        row.id === toolId
          ? { ...row, features: row.features.map((f) => (f.id === featureId ? { ...f, status } : f)) }
          : row,
      ),
    );
    toast(t(lang, 'admin.toastFeatureStatusUpdated'));
  }

  async function changeRole(userId: string, newRole: UserRow['role']) {
    setRoleConfirm(null);
    const { error } = await actions.admin.setUserRole({ userId, role: newRole });
    if (error) {
      toast(error.message ?? t(lang, 'admin.toastRoleError'), 'error');
      return;
    }
    setUserRows((prev) => prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u)));
    toast(t(lang, 'admin.toastRoleUpdated'));
  }

  return (
    <div className="space-y-10">
      {isSuperAdmin && (
        <section>
          <h2 className="text-lg font-semibold text-card-foreground">{t(lang, 'admin.accessConfig')}</h2>
          <form onSubmit={saveSettings} className="mt-3 space-y-4 rounded-lg border border-border bg-card p-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.authPasswordEnabled}
                onChange={(e) => setForm({ ...form, authPasswordEnabled: e.target.checked })}
              />
              {t(lang, 'admin.allowPassword')}
            </label>
            <div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.authMagicLinkEnabled}
                  onChange={(e) => setForm({ ...form, authMagicLinkEnabled: e.target.checked })}
                />
                {t(lang, 'admin.allowMagicLink')}
              </label>
              {form.authMagicLinkEnabled && !resendConfigured && (
                <p className="mt-1.5 rounded-md border border-destructive/60 bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
                  {t(lang, 'admin.resendMissingWarning')}
                </p>
              )}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.authDomainRestrictEnabled}
                onChange={(e) => setForm({ ...form, authDomainRestrictEnabled: e.target.checked })}
              />
              {t(lang, 'admin.restrictDomain')}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.bypassAuthEnabled}
                onChange={(e) => setForm({ ...form, bypassAuthEnabled: e.target.checked })}
              />
              {t(lang, 'admin.bypassAuth')}
            </label>
            <p className="label-mono -mt-2">{t(lang, 'admin.bypassAuthHint')}</p>
            <div>
              <label className="text-sm font-medium text-card-foreground">{t(lang, 'admin.allowedDomainsLabel')}</label>
              <input
                value={form.allowedDomains.join(', ')}
                onChange={(e) =>
                  setForm({ ...form, allowedDomains: e.target.value.split(',').map((d) => d.trim()) })
                }
                placeholder={t(lang, 'admin.allowedDomainsPlaceholder')}
                className="field mt-1"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-card-foreground">{t(lang, 'admin.featureBudgetLabel')}</label>
                <input
                  type="number"
                  min={1}
                  value={form.featureVoteBudget}
                  onChange={(e) => setForm({ ...form, featureVoteBudget: Number(e.target.value) })}
                  className="field mt-1"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-card-foreground">{t(lang, 'admin.toolBudgetLabel')}</label>
                <input
                  type="number"
                  min={1}
                  value={form.toolVoteBudget}
                  onChange={(e) => setForm({ ...form, toolVoteBudget: Number(e.target.value) })}
                  className="field mt-1"
                />
              </div>
            </div>
            <button type="submit" disabled={savingSettings} className="btn-primary">
              {savingSettings ? t(lang, 'admin.saving') : t(lang, 'admin.saveSettings')}
            </button>
          </form>
        </section>
      )}

      <section>
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-card-foreground">{t(lang, 'admin.catalogTitle')}</h2>
          {inDevelopmentCount > 0 && (
            <span className="label-mono rounded-md border border-primary px-2 py-0.5 text-primary">
              {t(lang, 'admin.inDevelopmentCount', { count: inDevelopmentCount })}
            </span>
          )}
        </div>
        <form onSubmit={createTool} className="mt-3 flex flex-wrap gap-2 rounded-lg border border-border bg-card p-4">
          <input
            value={newToolName}
            onChange={(e) => setNewToolName(e.target.value)}
            placeholder={t(lang, 'admin.toolNamePlaceholder')}
            className="field min-w-[10rem] flex-1"
          />
          <input
            value={newToolDescription}
            onChange={(e) => setNewToolDescription(e.target.value)}
            placeholder={t(lang, 'admin.toolDescPlaceholder')}
            className="field min-w-[14rem] flex-[2]"
          />
          <button type="submit" disabled={creatingTool} className="btn-primary">
            {t(lang, 'admin.add')}
          </button>
        </form>

        {selectedFeatureIds.size > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-primary/60 bg-primary/5 p-3">
            <span className="label-mono text-primary">{t(lang, 'admin.bulkSelected', { count: selectedFeatureIds.size })}</span>
            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as FeatureRow['status'])}
              className="rounded-md border border-border bg-muted px-2 py-1 text-xs text-foreground"
            >
              <option value="open">{t(lang, 'admin.featureStatusOpen')}</option>
              <option value="in_development">{t(lang, 'admin.featureStatusInDevelopment')}</option>
              <option value="done">{t(lang, 'admin.featureStatusDone')}</option>
              <option value="archived">{t(lang, 'admin.featureStatusArchived')}</option>
            </select>
            <button onClick={applyBulkStatus} disabled={bulkApplying} className="btn-primary !px-3 !py-1 text-xs">
              {t(lang, 'admin.bulkApply')}
            </button>
            <button onClick={() => setSelectedFeatureIds(new Set())} className="btn-ghost !px-3 !py-1 text-xs">
              {t(lang, 'common.cancel')}
            </button>
          </div>
        )}

        <ul className="mt-4 space-y-3">
          {filteredToolRows.map((tool) => {
            const toolVotesTotal = tool.votesCount + tool.features.reduce((sum, f) => sum + f.votesCount, 0);
            return (
              <li key={tool.id} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-medium text-card-foreground">{tool.name}</h3>
                      <StatusChip status={tool.status} lang={lang} />
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{tool.description}</p>
                    {tool.status === 'in_development' && (
                      <input
                        defaultValue={tool.progressNote ?? ''}
                        onBlur={(e) => setToolNote(tool.id, e.target.value)}
                        placeholder={t(lang, 'admin.progressNotePlaceholder')}
                        maxLength={200}
                        className="field mt-2 !py-1 text-xs"
                      />
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <DifficultySelect
                      value={tool.difficulty}
                      onChange={(difficulty) => setToolDifficulty(tool.id, difficulty)}
                      lang={lang}
                    />
                    <select
                      value={tool.status}
                      onChange={(e) => setToolStage(tool.id, e.target.value as ToolRow['status'])}
                      className="rounded-md border border-border bg-muted px-2 py-1 text-xs text-foreground"
                    >
                      <option value="suggested">{t(lang, 'admin.statusSuggested')}</option>
                      <option value="in_development">{t(lang, 'admin.statusInDevelopment')}</option>
                      <option value="existing">{t(lang, 'admin.statusExisting')}</option>
                    </select>
                    {deleteToolConfirm === tool.id ? (
                      <div className="flex items-center gap-1.5">
                        <span className="label-mono text-destructive">
                          {t(lang, 'admin.confirmDeleteToolCounts', { features: tool.features.length, votes: toolVotesTotal })}
                        </span>
                        <button
                          onClick={() => deleteTool(tool.id)}
                          className="rounded-md border border-destructive bg-destructive/10 px-2 py-1 text-xs text-destructive"
                        >
                          {t(lang, 'admin.delete')}
                        </button>
                        <button onClick={() => setDeleteToolConfirm(null)} className="btn-ghost !px-2 !py-1 text-xs">
                          {t(lang, 'common.cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setDeleteToolConfirm(tool.id)}
                        className="rounded-md border border-destructive px-3 py-1 text-xs text-destructive transition hover:bg-destructive/10"
                      >
                        {t(lang, 'admin.delete')}
                      </button>
                    )}
                  </div>
                </div>

                {tool.features.length > 0 && (
                  <ul className="mt-3 space-y-2 border-t border-border pt-3">
                    {tool.features.map((feature) => (
                      <li key={feature.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <label className="flex min-w-0 items-center gap-2">
                            <input
                              type="checkbox"
                              checked={selectedFeatureIds.has(feature.id)}
                              onChange={() => toggleFeatureSelected(feature.id)}
                            />
                            <span
                              className={`truncate text-foreground ${
                                feature.status === 'done' || feature.status === 'archived'
                                  ? 'line-through text-muted-foreground'
                                  : ''
                              }`}
                            >
                              {feature.title}
                            </span>
                          </label>
                          <div className="flex shrink-0 items-center gap-2">
                            <DifficultySelect
                              value={feature.difficulty}
                              onChange={(difficulty) => setFeatureDifficulty(tool.id, feature.id, difficulty)}
                              lang={lang}
                            />
                            <select
                              value={feature.status}
                              onChange={(e) => changeFeatureStatus(tool.id, feature.id, e.target.value as FeatureRow['status'])}
                              className="rounded-md border border-border bg-muted px-2 py-1 text-xs text-foreground"
                            >
                              <option value="open">{t(lang, 'admin.featureStatusOpen')}</option>
                              <option value="in_development">{t(lang, 'admin.featureStatusInDevelopment')}</option>
                              <option value="done">{t(lang, 'admin.featureStatusDone')}</option>
                              <option value="archived">{t(lang, 'admin.featureStatusArchived')}</option>
                            </select>
                            {deleteFeatureConfirm === feature.id ? (
                              <div className="flex items-center gap-1.5">
                                <span className="label-mono text-destructive">
                                  {t(lang, 'admin.confirmDeleteFeatureCounts', { votes: feature.votesCount })}
                                </span>
                                <button
                                  onClick={() => deleteFeature(tool.id, feature.id)}
                                  className="rounded-md border border-destructive bg-destructive/10 px-2 py-1 text-xs text-destructive"
                                >
                                  {t(lang, 'admin.delete')}
                                </button>
                                <button onClick={() => setDeleteFeatureConfirm(null)} className="btn-ghost !px-2 !py-1 text-xs">
                                  {t(lang, 'common.cancel')}
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setDeleteFeatureConfirm(feature.id)}
                                className="text-xs text-destructive hover:underline"
                              >
                                {t(lang, 'admin.delete')}
                              </button>
                            )}
                          </div>
                        </div>
                        {feature.status === 'in_development' && (
                          <input
                            defaultValue={feature.progressNote ?? ''}
                            onBlur={(e) => setFeatureNote(tool.id, feature.id, e.target.value)}
                            placeholder={t(lang, 'admin.progressNotePlaceholder')}
                            maxLength={200}
                            className="field ml-6 !py-1 text-xs"
                            style={{ width: 'calc(100% - 1.5rem)' }}
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {isSuperAdmin && (
        <section>
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-card-foreground">{t(lang, 'admin.usersTitle')}</h2>
            {guestCount > 0 && (
              <button
                onClick={purgeGuests}
                disabled={purging}
                className="rounded-md border border-destructive px-3 py-1 text-xs text-destructive transition hover:bg-destructive/10"
              >
                {t(lang, 'admin.purgeGuests', { count: guestCount })}
              </button>
            )}
          </div>
          <ul className="mt-3 space-y-2">
            {userRows.map((u) => (
              <li
                key={u.id}
                className="flex items-center justify-between rounded-lg border border-border bg-card p-3 text-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-card-foreground">{u.name}</p>
                    {u.isGuest && (
                      <span className="label-mono hatch rounded-md border border-border px-2 py-0.5">
                        {t(lang, 'admin.guestChip')}
                      </span>
                    )}
                  </div>
                  <p className="label-mono mt-0.5">{u.email}</p>
                </div>
                {roleConfirm && roleConfirm.userId === u.id ? (
                  <div className="flex items-center gap-1.5">
                    <span className="label-mono text-primary">
                      {t(lang, 'admin.confirmRoleChange', { role: roleConfirm.role })}
                    </span>
                    <button
                      onClick={() => changeRole(u.id, roleConfirm.role)}
                      className="btn-primary !px-2 !py-1 text-xs"
                    >
                      {t(lang, 'admin.confirmRoleYes')}
                    </button>
                    <button onClick={() => setRoleConfirm(null)} className="btn-ghost !px-2 !py-1 text-xs">
                      {t(lang, 'common.cancel')}
                    </button>
                  </div>
                ) : (
                  <select
                    value={u.role}
                    disabled={u.id === currentUserId || u.isGuest}
                    onChange={(e) => setRoleConfirm({ userId: u.id, role: e.target.value as UserRow['role'] })}
                    className="rounded-md border border-border bg-muted px-2 py-1 text-xs text-foreground disabled:opacity-50"
                  >
                    <option value="user">user</option>
                    <option value="admin">admin</option>
                    <option value="super_admin">super_admin</option>
                  </select>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
