import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { actions } from 'astro:actions';
import { t, type Lang } from '../i18n/translations';

interface NotificationRow {
  id: string;
  entityType: 'feature' | 'tool';
  entityId: string;
  entityTitle: string;
  status: string;
  read: boolean;
  createdAt: Date;
}

interface Props {
  lang: Lang;
}

const messageKey: Record<string, string> = {
  'feature:in_development': 'notifications.featureInDevelopment',
  'feature:done': 'notifications.featureDone',
  'tool:in_development': 'notifications.toolInDevelopment',
  'tool:existing': 'notifications.toolExisting',
  'feature:comment': 'notifications.featureComment',
  'tool:comment': 'notifications.toolComment',
};

function hrefFor(item: Pick<NotificationRow, 'entityType' | 'entityId'>): string {
  return item.entityType === 'feature' ? `/#feature-${item.entityId}` : `/suggestions#tool-${item.entityId}`;
}

export default function NotificationBell({ lang }: Props) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSlot(document.getElementById('topbar-notif-slot'));
    actions.listNotifications().then(({ data }) => {
      if (data) setItems(data);
    });
  }, []);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('click', onClickOutside);
    return () => document.removeEventListener('click', onClickOutside);
  }, []);

  const unreadCount = items.filter((i) => !i.read).length;

  async function toggleOpen() {
    const willOpen = !open;
    setOpen(willOpen);
    if (willOpen && unreadCount > 0) {
      const ids = items.filter((i) => !i.read).map((i) => i.id);
      setItems((prev) => prev.map((i) => ({ ...i, read: true })));
      await actions.markNotificationsRead({ ids });
    }
  }

  if (!slot) return null;

  return createPortal(
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-label={t(lang, 'notifications.title')}
        className="btn-ghost relative !p-1.5"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-[10px] font-medium text-primary-foreground">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-lg border border-border bg-card p-2 shadow-lg shadow-black/30">
          <p className="label-mono px-2 py-1.5">{t(lang, 'notifications.title')}</p>
          {items.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">{t(lang, 'notifications.empty')}</p>
          ) : (
            <ul className="max-h-80 space-y-1 overflow-y-auto">
              {items.map((item) => {
                const key = messageKey[`${item.entityType}:${item.status}`];
                return (
                  <li key={item.id}>
                    <a
                      href={hrefFor(item)}
                      onClick={() => setOpen(false)}
                      className="block rounded-md px-2 py-2 text-sm text-card-foreground hover:bg-muted"
                    >
                      {key ? t(lang, key, { title: item.entityTitle }) : item.entityTitle}
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>,
    slot,
  );
}
