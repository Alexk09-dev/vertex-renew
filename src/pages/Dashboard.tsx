import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CircleDollarSign,
  FileUp,
  PiggyBank,
  TrendingDown,
} from 'lucide-react';
import { PageHeader } from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/misc';
import { useI18n } from '@/lib/i18n';
import { useRouter } from '@/lib/router';
import { useStore } from '@/lib/store';
import type { Contract } from '@/lib/types';
import {
  addMonths,
  annualValue,
  cn,
  daysToNoticeDeadline,
  formatDate,
  formatMoney,
  monthLabel,
  noticeDeadline,
  toEur,
  today,
  urgencyOf,
  type Urgency,
} from '@/lib/utils';

const urgencyClasses: Record<Urgency, { dot: string; bar: string; text: string }> = {
  red: { dot: 'bg-danger', bar: 'bg-danger', text: 'text-danger' },
  orange: { dot: 'bg-warning', bar: 'bg-warning', text: 'text-warning' },
  green: { dot: 'bg-success', bar: 'bg-success', text: 'text-success' },
};

function KpiCard({
  label,
  value,
  hint,
  icon,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
  tone?: 'neutral' | 'primary' | 'success';
}) {
  return (
    <Card className="overflow-hidden">
      <CardContent className="flex flex-col gap-2 py-4">
        <div className="flex items-start justify-between gap-2">
          <span className="text-[12.5px] font-medium text-muted-foreground">{label}</span>
          <span
            className={cn(
              'grid h-7 w-7 place-items-center rounded-md',
              tone === 'primary' ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground',
              tone === 'success' && 'bg-success/10 text-success'
            )}
          >
            {icon}
          </span>
        </div>
        <p className="text-[24px] font-semibold leading-none tracking-tight tabular-nums">{value}</p>
        <p className="text-[11.5px] leading-snug text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

export function DashboardPage() {
  const { t, locale } = useI18n();
  const { navigate } = useRouter();
  const { db, vendorName } = useStore();

  const active = db.contracts.filter((contract) => contract.status !== 'cancelled');

  const totalSpend = active.reduce(
    (sum, contract) => sum + toEur(annualValue(contract.price_amount, contract.billing_cycle), contract.currency),
    0
  );

  const expiring120 = active.filter((contract) => {
    const days = daysToNoticeDeadline(contract.end_date, contract.notice_days);
    return days >= -365 && days <= 120;
  }).length;

  const openNegotiations = db.negotiations.filter((negotiation) => negotiation.status !== 'closed');
  const potential = openNegotiations.reduce(
    (sum, negotiation) => sum + (negotiation.savings_high ?? 0),
    0
  );
  const realized = db.negotiations.reduce((sum, negotiation) => sum + (negotiation.savings_amount ?? 0), 0);

  const actionItems = useMemo(
    () =>
      active
        .map((contract) => ({
          contract,
          days: daysToNoticeDeadline(contract.end_date, contract.notice_days),
        }))
        .filter((item) => item.days <= 60)
        .sort((a, b) => a.days - b.days),
    [active]
  );

  const months = useMemo(() => {
    const start = new Date(today().getFullYear(), today().getMonth(), 1);
    return Array.from({ length: 6 }, (_, index) => {
      const date = addMonths(start, index);
      const from = new Date(date.getFullYear(), date.getMonth(), 1);
      const to = new Date(date.getFullYear(), date.getMonth() + 1, 0);
      const items = active
        .map((contract) => ({ contract, deadline: noticeDeadline(contract.end_date, contract.notice_days) }))
        .filter((item) => item.deadline >= from && item.deadline <= to)
        .sort((a, b) => a.deadline.getTime() - b.deadline.getTime());
      return { date, items };
    });
  }, [active]);

  const hasContracts = db.contracts.length > 0;

  return (
    <>
      <PageHeader
        title={t('dash.title')}
        subtitle={t('dash.subtitle')}
        action={
          <>
            <Button variant="outline" size="sm" onClick={() => navigate('/import')}>
              <FileUp className="h-3.5 w-3.5" />
              {t('contracts.import')}
            </Button>
            <Button size="sm" onClick={() => navigate('/contracts?new=1')}>
              {t('contracts.add')}
            </Button>
          </>
        }
      />

      {!hasContracts ? (
        <EmptyState
          icon={<FileUp className="h-5 w-5" />}
          title={t('contracts.empty.title')}
          body={t('dash.noData')}
          action={<Button onClick={() => navigate('/import')}>{t('contracts.empty.cta')}</Button>}
          secondary={
            <Button variant="outline" onClick={() => navigate('/contracts?new=1')}>
              {t('contracts.empty.secondary')}
            </Button>
          }
        />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label={t('dash.kpi.spend')}
              value={formatMoney(Math.round(totalSpend), 'EUR', locale)}
              hint={t('dash.kpi.spendHint')}
              icon={<CircleDollarSign className="h-4 w-4" />}
              tone="primary"
            />
            <KpiCard
              label={t('dash.kpi.expiring')}
              value={String(expiring120)}
              hint={t('dash.kpi.expiringHint')}
              icon={<CalendarClock className="h-4 w-4" />}
            />
            <KpiCard
              label={t('dash.kpi.potential')}
              value={formatMoney(Math.round(potential), 'EUR', locale)}
              hint={t('dash.kpi.potentialHint')}
              icon={<TrendingDown className="h-4 w-4" />}
            />
            <KpiCard
              label={t('dash.kpi.realized')}
              value={formatMoney(Math.round(realized), 'EUR', locale)}
              hint={t('dash.kpi.realizedHint')}
              icon={<PiggyBank className="h-4 w-4" />}
              tone="success"
            />
          </div>
          <p className="text-[11px] text-muted-foreground">{t('dash.fxNote')}</p>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader className="flex-row items-start justify-between gap-3 pb-1">
                <div className="space-y-0.5">
                  <CardTitle>{t('dash.timeline.title')}</CardTitle>
                  <p className="text-[12.5px] text-muted-foreground">{t('dash.timeline.subtitle')}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                  {(['red', 'orange', 'green'] as Urgency[]).map((tone) => (
                    <span key={tone} className="inline-flex items-center gap-1.5">
                      <span className={cn('h-1.5 w-1.5 rounded-full', urgencyClasses[tone].dot)} />
                      {t(`dash.timeline.legend.${tone}`)}
                    </span>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="pt-3">
                {months.every((month) => month.items.length === 0) ? (
                  <p className="py-8 text-center text-[13px] text-muted-foreground">{t('dash.timeline.empty')}</p>
                ) : (
                  <>
                    {/* Desktop: month columns */}
                    <div className="hidden grid-cols-6 gap-2 sm:grid">
                      {months.map((month) => (
                        <div key={month.date.toISOString()} className="min-w-0">
                          <p className="mb-2 border-b border-border pb-1.5 text-[11.5px] font-medium uppercase tracking-wide text-muted-foreground">
                            {monthLabel(month.date, locale)}
                          </p>
                          <div className="space-y-1.5">
                            {month.items.length === 0 ? (
                              <p className="text-[11px] text-muted-foreground/60">—</p>
                            ) : (
                              month.items.map(({ contract, deadline }) => {
                                const urgency = urgencyOf(daysToNoticeDeadline(contract.end_date, contract.notice_days));
                                return (
                                  <button
                                    key={contract.id}
                                    type="button"
                                    onClick={() => navigate(`/contracts/${contract.id}`)}
                                    className="group w-full rounded-md border border-border bg-background p-2 text-left transition-colors hover:border-primary/40 hover:bg-accent/40"
                                  >
                                    <span className="flex items-center gap-1.5">
                                      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', urgencyClasses[urgency].dot)} />
                                      <span className="truncate text-[11.5px] font-medium">{vendorName(contract.vendor_id)}</span>
                                    </span>
                                    <span className="mt-0.5 block text-[10.5px] leading-tight text-muted-foreground">
                                      {deadline.getDate()}. {monthLabel(deadline, locale)}
                                    </span>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Mobile: list */}
                    <ul className="space-y-2 sm:hidden">
                      {months.flatMap((month) =>
                        month.items.map(({ contract, deadline }) => {
                          const urgency = urgencyOf(daysToNoticeDeadline(contract.end_date, contract.notice_days));
                          return (
                            <li key={contract.id}>
                              <button
                                type="button"
                                onClick={() => navigate(`/contracts/${contract.id}`)}
                                className="flex w-full items-center gap-2 rounded-md border border-border p-2.5 text-left"
                              >
                                <span className={cn('h-8 w-1 rounded-full', urgencyClasses[urgency].bar)} />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-[13px] font-medium">
                                    {vendorName(contract.vendor_id)} · {contract.product}
                                  </span>
                                  <span className="block text-[11.5px] text-muted-foreground">
                                    {formatDate(deadline.toISOString().slice(0, 10), locale)}
                                  </span>
                                </span>
                                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                              </button>
                            </li>
                          );
                        })
                      )}
                      {months.every((month) => month.items.length === 0) ? (
                        <li className="py-6 text-center text-[13px] text-muted-foreground">{t('dash.timeline.empty')}</li>
                      ) : null}
                    </ul>
                  </>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="flex items-center gap-2">
                  {t('dash.actions.title')}
                  {actionItems.length > 0 ? <Badge tone="danger">{actionItems.length}</Badge> : null}
                </CardTitle>
                <p className="text-[12.5px] text-muted-foreground">{t('dash.actions.subtitle')}</p>
              </CardHeader>
              <CardContent className="pt-3">
                {actionItems.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-8 text-center">
                    <p className="text-[13px] text-muted-foreground">{t('dash.actions.empty')}</p>
                    <Button variant="outline" size="sm" onClick={() => navigate('/contracts?new=1')}>
                      {t('dash.actions.emptyCta')}
                    </Button>
                  </div>
                ) : (
                  <ul className="-mx-1 divide-y divide-border">
                    {actionItems.map(({ contract, days }) => {
                      const urgency = urgencyOf(days);
                      return (
                        <li key={contract.id} className="px-1 py-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => navigate(`/contracts/${contract.id}`)}
                                className="block max-w-full truncate text-left text-[13.5px] font-medium hover:text-primary"
                              >
                                {vendorName(contract.vendor_id)}
                                <span className="font-normal text-muted-foreground"> · {contract.product}</span>
                              </button>
                              <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                                {formatMoney(annualValue(contract.price_amount, contract.billing_cycle), contract.currency, locale)}
                                {' / '}
                                {contract.billing_cycle === 'monthly' ? t('cycle.monthly') : t('cycle.annual')}
                              </p>
                            </div>
                            <span
                              className={cn(
                                'shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                                days < 0
                                  ? 'bg-danger/10 text-danger'
                                  : urgency === 'red'
                                    ? 'bg-danger/10 text-danger'
                                    : 'bg-warning/10 text-warning'
                              )}
                            >
                              {days < 0 ? `T+${Math.abs(days)}` : `T-${days}`}
                            </span>
                          </div>
                          {days < 0 ? (
                            <div className="mt-1 space-y-1">
                              <p className="flex items-start gap-1 text-[11px] text-danger">
                                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                                {t('dash.actions.missed', {
                                  date: formatDate(contract.end_date, locale),
                                })}
                              </p>
                              <button
                                type="button"
                                onClick={() => navigate(`/contracts/${contract.id}`)}
                                className="text-[11px] font-medium text-primary hover:underline"
                              >
                                {t('dash.actions.missedCta')}
                              </button>
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
