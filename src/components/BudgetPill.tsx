import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { t, type Lang } from '../i18n/translations';

interface Props {
  lang: Lang;
  remaining: number;
  budget: number;
}

export default function BudgetPill({ lang, remaining, budget }: Props) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setSlot(document.getElementById('topbar-budget-slot'));
  }, []);

  if (!slot) return null;

  const pct = budget > 0 ? Math.min(100, ((budget - remaining) / budget) * 100) : 0;

  return createPortal(
    <div
      className="hidden items-center gap-2 rounded-full border border-border bg-card px-3 py-1 sm:flex"
      title={t(lang, 'featureBoard.budgetAvailable', { remaining, budget })}
    >
      <span className="label-mono">{remaining}/{budget}</span>
      <span className="h-1.5 w-9 overflow-hidden rounded-full bg-muted">
        <span className="block h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
      </span>
    </div>,
    slot,
  );
}
