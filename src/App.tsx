import { Loader2, RefreshCw } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { AuthPage } from './pages/Auth';
import { BenchmarksPage } from './pages/Benchmarks';
import { ContractDetailPage } from './pages/ContractDetail';
import { ContractsPage } from './pages/Contracts';
import { DashboardPage } from './pages/Dashboard';
import { ImportPage } from './pages/Import';
import { PrivacyPage } from './pages/Privacy';
import { SavingsPage } from './pages/Savings';
import { SettingsPage } from './pages/Settings';
import { AuthProvider, useAuth } from './lib/auth';
import { I18nProvider, useI18n } from './lib/i18n';
import { RouterProvider, useRouter } from './lib/router';
import { StoreProvider, useStore } from './lib/store';
import { ThemeProvider } from './lib/theme';
import { Button } from './components/ui/button';

function Routes() {
  const { path, segments } = useRouter();

  if (path === '/' || path === '') return <DashboardPage />;
  if (path === '/contracts') return <ContractsPage />;
  if (segments[0] === 'contracts' && segments[1]) return <ContractDetailPage contractId={segments[1]} />;
  if (path === '/import') return <ImportPage />;
  if (path === '/benchmarks') return <BenchmarksPage />;
  if (path === '/savings') return <SavingsPage />;
  if (path === '/settings') return <SettingsPage />;
  if (path === '/privacy') return <PrivacyPage />;

  return <DashboardPage />;
}

function LoadingScreen() {
  const { t } = useI18n();
  return (
    <div className="grid min-h-screen place-items-center bg-background">
      <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        {t('common.loading')}
      </div>
    </div>
  );
}

function ErrorScreen({ message }: { message: string }) {
  const { t } = useI18n();
  const { reload } = useStore();
  return (
    <div className="grid min-h-screen place-items-center bg-background px-4">
      <div className="max-w-sm space-y-3 text-center">
        <p className="text-[14px] font-medium">{t('common.loadError')}</p>
        <p className="text-[12.5px] text-muted-foreground">{message}</p>
        <Button variant="outline" onClick={() => void reload()}>
          <RefreshCw className="h-3.5 w-3.5" />
          {t('common.retry')}
        </Button>
      </div>
    </div>
  );
}

function Gate() {
  const { session, profile, loading } = useAuth();
  const { path } = useRouter();
  const { loading: storeLoading, error } = useStore();

  if (path === '/privacy') {
    return <PrivacyPage standalone />;
  }

  if (loading) return <LoadingScreen />;
  if (!session) return <AuthPage />;
  if (!profile) return <ErrorScreen message="profile_missing" />;
  if (storeLoading) return <LoadingScreen />;
  if (error) return <ErrorScreen message={error} />;

  return (
    <AppShell>
      <Routes />
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
          <StoreProvider>
            <RouterProvider>
              <Gate />
            </RouterProvider>
          </StoreProvider>
        </AuthProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
