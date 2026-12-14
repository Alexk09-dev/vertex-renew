import { useEffect, useState } from 'react';
import {
  BarChart3,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Settings as SettingsIcon,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n, type TranslationKey } from '@/lib/i18n';
import { useRouter } from '@/lib/router';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { daysToNoticeDeadline } from '@/lib/utils';
import { NotificationBell } from './NotificationBell';
import { FeedbackButton } from './FeedbackButton';

const NAV: { to: string; label: TranslationKey; icon: typeof LayoutDashboard }[] = [
  { to: '/', label: 'nav.dashboard', icon: LayoutDashboard },
  { to: '/contracts', label: 'nav.contracts', icon: FileText },
  { to: '/import', label: 'nav.import', icon: Sparkles },
  { to: '/benchmarks', label: 'nav.benchmarks', icon: BarChart3 },
  { to: '/savings', label: 'nav.savings', icon: PiggyBank },
  { to: '/settings', label: 'nav.settings', icon: SettingsIcon },
];

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
          <path
            d="M5 6.5 12 19l7-12.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="leading-tight">
        <span className="block text-[14.5px] font-semibold tracking-tight">Vertex Renew</span>
        <span className="block text-[11px] text-muted-foreground">{useI18n().t('app.tagline')}</span>
      </span>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, lang, setLang } = useI18n();
  const { theme, toggle } = useTheme();
  const { path, navigate } = useRouter();
  const { db } = useStore();
  const { profile, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [path]);

  const actionCount = db.contracts.filter((contract) => {
    if (contract.status === 'cancelled' || contract.status === 'renewed') return false;
    return daysToNoticeDeadline(contract.end_date, contract.notice_days) <= 45;
  }).length;

  const navList = (
    <nav className="flex flex-col gap-0.5">
      {NAV.map((item) => {
        const active =
          item.to === '/' ? path === '/' : path === item.to || path.startsWith(`${item.to}/`);
        const Icon = item.icon;
        return (
          <button
            key={item.to}
            type="button"
            onClick={() => navigate(item.to)}
            className={cn(
              'group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13.5px] font-medium transition-colors',
              active
                ? 'bg-accent text-accent-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="flex-1">{t(item.label)}</span>
            {item.to === '/contracts' ? (
              <span className="text-[11.5px] tabular-nums text-muted-foreground">{db.contracts.length}</span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );

  const controls = (
    <div className="flex flex-col gap-2">
      <div className="flex rounded-md border border-border bg-card p-0.5">
        {(['sk', 'en'] as const).map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => setLang(code)}
            className={cn(
              'flex-1 rounded px-2 py-1 text-[12px] font-medium uppercase transition-colors',
              lang === code ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
            aria-pressed={lang === code}
          >
            {code}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={toggle}
        className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        {theme === 'dark' ? t('shell.theme.light') : t('shell.theme.dark')}
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-border bg-card/70 px-3 py-4 lg:flex">
        <div className="px-1.5">
          <Logo />
        </div>
        <div className="mt-6 flex-1">{navList}</div>
        <div className="mb-3 space-y-1.5 rounded-lg border border-border bg-background p-2.5">
          <p className="truncate text-[11.5px] text-muted-foreground" title={profile?.email}>
            {profile?.email}
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground hover:text-foreground"
          >
            <LogOut className="h-3 w-3" />
            {t('auth.signout')}
          </button>
          <button
            type="button"
            onClick={() => navigate('/privacy')}
            className="block text-[11.5px] text-muted-foreground hover:text-foreground"
          >
            {t('privacy.title')}
          </button>
          <p className="pt-1 text-[10.5px] text-muted-foreground/70">
            v{import.meta.env.VITE_APP_VERSION ?? '1.0.0'}
          </p>
        </div>
        {controls}
        <div className="mt-2">
          <FeedbackButton />
        </div>
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-background/90 px-4 py-2.5 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="grid h-9 w-9 place-items-center rounded-md border border-border bg-card text-muted-foreground"
          aria-label={t('shell.menu')}
        >
          <Menu className="h-4 w-4" />
        </button>
        <span className="text-[14px] font-semibold tracking-tight">Vertex Renew</span>
        <div className="flex items-center gap-1.5">
          <NotificationBell />
        </div>
      </header>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-foreground/40" onClick={() => setMobileOpen(false)} />
          <div className="animate-rise absolute inset-y-0 left-0 flex w-64 flex-col border-r border-border bg-card px-3 py-4">
            <div className="flex items-center justify-between">
              <Logo />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted"
                aria-label={t('common.close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 flex-1">{navList}</div>
            {controls}
          </div>
        </div>
      ) : null}

      <div className="lg:pl-60">
        {/* Desktop header */}
        <header className="sticky top-0 z-20 hidden items-center justify-between gap-4 border-b border-border bg-background/85 px-8 py-3 backdrop-blur lg:flex">
          <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
            <span className="font-medium text-foreground">{db.company.name}</span>
            <span aria-hidden>·</span>
            <span>
              {db.company.size_employees} {t('settings.employees').toLowerCase()}
            </span>
            {actionCount > 0 ? (
              <>
                <span aria-hidden>·</span>
                <span className="inline-flex items-center gap-1 text-danger">
                  <span className="h-1.5 w-1.5 rounded-full bg-danger" />
                  {actionCount} · {t('nav.needsAction')}
                </span>
              </>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <FeedbackButton compact />
            <NotificationBell />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1180px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-1">
        <h1 className="text-[22px] font-semibold tracking-tight sm:text-2xl">{title}</h1>
        {subtitle ? <p className="text-[13.5px] text-muted-foreground">{subtitle}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}
