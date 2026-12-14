import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useRouter } from '@/lib/router';
import { useStore } from '@/lib/store';
import { cn } from '@/lib/utils';
import { Badge } from './ui/badge';

export function NotificationBell() {
  const { t, locale } = useI18n();
  const { navigate } = useRouter();
  const { db, unreadCount, markAllNotificationsRead, markNotificationRead } = useStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const notifications = [...db.notifications].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="relative grid h-9 w-9 place-items-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:text-foreground"
        aria-label={t('shell.notifications')}
        aria-expanded={open}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
            {unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 z-40 mt-2 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-lg border border-border bg-card shadow-xl">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <p className="text-[13px] font-semibold">{t('shell.notifications')}</p>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={() => void markAllNotificationsRead()}
                className="text-[12px] font-medium text-primary hover:underline"
              >
                {t('shell.markAllRead')}
              </button>
            ) : null}
          </div>
          <div className="max-h-80 overflow-y-auto scroll-area">
            {notifications.length === 0 ? (
              <p className="px-4 py-6 text-center text-[13px] text-muted-foreground">{t('shell.noNotifications')}</p>
            ) : (
              <ul className="divide-y divide-border">
                {notifications.map((notification) => (
                  <li key={notification.id}>
                    <button
                      type="button"
                      onClick={() => {
                        void markNotificationRead(notification.id);
                        setOpen(false);
                        if (notification.contract_id) navigate(`/contracts/${notification.contract_id}`);
                      }}
                      className={cn(
                        'flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-muted/60',
                        !notification.read && 'bg-accent/40'
                      )}
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="text-[13px] font-medium leading-snug">{notification.title}</span>
                        {!notification.read ? <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" /> : null}
                      </span>
                      <span className="text-[12px] text-muted-foreground">{notification.body}</span>
                      <span className="mt-0.5 flex items-center gap-2">
                        <Badge tone="outline">T-{notification.lead_days}</Badge>
                        <span className="text-[11px] text-muted-foreground">
                          {new Date(notification.created_at).toLocaleDateString(locale)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

