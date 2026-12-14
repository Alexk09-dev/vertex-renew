import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  ExternalLink,
  Layers,
  Pencil,
  Plus,
  Scale,
  Sparkles,
  Trash2,
  TrendingDown,
  Users,
} from 'lucide-react';
import { PageHeader } from '@/components/AppShell';
import { ContractForm, contractToInput } from '@/components/ContractForm';
import { DraftPanel } from '@/components/DraftPanel';
import { StrategyPanel } from '@/components/StrategyPanel';
import { StatusBadge } from './Contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Modal, SectionHeading } from '@/components/ui/misc';
import { useI18n } from '@/lib/i18n';
import { useRouter } from '@/lib/router';
import { useStore } from '@/lib/store';
import {
  annualValue,
  daysToEnd,
  daysToNoticeDeadline,
  formatDate,
  formatMoney,
  noticeDeadline,
  seatUtilization,
  toEur,
} from '@/lib/utils';

function FieldRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/60 py-1.5 last:border-0">
      <dt className="text-[12.5px] text-muted-foreground">{label}</dt>
      <dd className="text-right text-[13px] font-medium tabular-nums">{value}</dd>
    </div>
  );
}

export function ContractDetailPage({ contractId }: { contractId: string }) {
  const { t, locale } = useI18n();
  const { navigate } = useRouter();
  const {
    db,
    vendorOf,
    vendorName,
    benchFor,
    alternativesFor,
    negotiationsFor,
    createNegotiation,
    updateContract,
    deleteContract,
    documentUrl,
  } = useStore();

  const contract = db.contracts.find((item) => item.id === contractId);
  const [editOpen, setEditOpen] = useState(false);

  const negotiations = contract ? negotiationsFor(contract.id) : [];
  const negotiationIds = negotiations.map((negotiation) => negotiation.id);
  const contractEvents = db.events.filter(
    (event) =>
      event.payload?.contract_id === contractId ||
      (event.payload?.negotiation_id != null && negotiationIds.includes(String(event.payload.negotiation_id)))
  );
  const activeNegotiation = useMemo(
    () =>
      negotiations.find((item) => item.status !== 'closed') ??
      negotiations.slice().sort((a, b) => b.created_at.localeCompare(a.created_at))[0],
    [negotiations]
  );

  if (!contract) {
    return (
      <>
        <Button variant="ghost" size="sm" onClick={() => navigate('/contracts')} className="mb-4">
          <ArrowLeft className="h-3.5 w-3.5" />
          {t('detail.back')}
        </Button>
        <p className="text-[13.5px] text-muted-foreground">{t('detail.notFound')}</p>
      </>
    );
  }

  const vendor = vendorOf(contract);
  const benchmark = benchFor(contract);
  const alternatives = alternativesFor(contract.id);
  const annual = annualValue(contract.price_amount, contract.billing_cycle);
  const deadline = noticeDeadline(contract.end_date, contract.notice_days);
  const days = daysToNoticeDeadline(contract.end_date, contract.notice_days);
  const utilization = seatUtilization(contract.seats_purchased, contract.seats_used);
  const annualPerSeat = contract.seats_purchased ? annual / contract.seats_purchased : null;
  const benchmarkDelta =
    benchmark && annualPerSeat ? ((annualPerSeat - benchmark.price_per_seat) / benchmark.price_per_seat) * 100 : null;

  const startNegotiation = async () => {
    if (activeNegotiation) return activeNegotiation.id;
    const negotiation = await createNegotiation(contract.id);
    return negotiation.id;
  };

  return (
    <>
      <button
        type="button"
        onClick={() => navigate('/contracts')}
        className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {t('detail.back')}
      </button>

      <PageHeader
        title={`${vendorName(contract.vendor_id)} · ${contract.product}`}
        subtitle={`${contract.currency} · ${contract.billing_cycle === 'monthly' ? t('cycle.monthly') : t('cycle.annual')} · ${t(`source.${contract.source}`)}`}
        action={
          <>
            <StatusBadge status={contract.status} />
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="h-3.5 w-3.5" />
              {t('detail.edit')}
            </Button>
            {!activeNegotiation ? (
              <Button
                size="sm"
                onClick={() => {
                  void startNegotiation();
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {t('detail.prepare')}
              </Button>
            ) : null}
          </>
        }
      />

      <div className="space-y-5">
        <div className="grid gap-3 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-1">
              <CardTitle className="flex items-center gap-2 text-[13.5px]">
                <TrendingDown className="h-3.5 w-3.5 text-primary" />
                {t('detail.pricing')}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-2">
              <dl>
                <FieldRow
                  label={contract.billing_cycle === 'monthly' ? t('cycle.monthly') : t('cycle.annual')}
                  value={formatMoney(contract.price_amount, contract.currency, locale)}
                />
                <FieldRow label={t('detail.annualValue')} value={formatMoney(annual, contract.currency, locale)} />
                <FieldRow
                  label={t('detail.seatsPurchased')}
                  value={`${contract.seats_purchased}${annualPerSeat ? ` · ${formatMoney(Math.round(annualPerSeat), contract.currency, locale)}/${t('detail.seats').toLowerCase()}` : ''}`}
                />
                <FieldRow
                  label={t('detail.priceCap')}
                  value={
                    contract.price_increase_cap_percent != null
                      ? `${contract.price_increase_cap_percent} %`
                      : t('common.none')
                  }
                />
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1">
              <CardTitle className="flex items-center gap-2 text-[13.5px]">
                <CalendarClock className="h-3.5 w-3.5 text-primary" />
                {t('detail.dates')}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-2">
              <dl>
                <FieldRow label={t('detail.startDate')} value={formatDate(contract.start_date, locale)} />
                <FieldRow label={t('detail.endDate')} value={formatDate(contract.end_date, locale)} />
                <FieldRow label={t('detail.noticeDays')} value={`${contract.notice_days}`} />
                <FieldRow
                  label={t('detail.computedNotice')}
                  value={
                    <span className={days <= 30 ? 'text-danger' : days <= 60 ? 'text-warning' : undefined}>
                      {formatDate(deadline.toISOString().slice(0, 10), locale)}
                    </span>
                  }
                />
              </dl>
              <p className="mt-2 text-[11.5px] text-muted-foreground">
                {days < 0
                  ? `${t('dash.actions.overdue')} (${Math.abs(days)} ${t('common.days')})`
                  : `T-${days} · ${t('detail.daysToNotice')} · ${t('detail.endDate').toLowerCase()} ${daysToEnd(contract.end_date)} ${t('common.days')}`}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1">
              <CardTitle className="flex items-center gap-2 text-[13.5px]">
                <Scale className="h-3.5 w-3.5 text-primary" />
                {t('detail.terms')}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-2">
              <dl>
                <FieldRow
                  label={t('detail.autoRenew')}
                  value={contract.auto_renew ? t('detail.yes') : t('detail.no')}
                />
                <FieldRow label={t('contracts.filter.status')} value={<StatusBadge status={contract.status} />} />
                <FieldRow
                  label={t('contracts.filter.vendor')}
                  value={
                    vendor?.website ? (
                      <a
                        href={`https://${vendor.website}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        {vendor.website}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      vendorName(contract.vendor_id)
                    )
                  }
                />
                <FieldRow label={t('common.currency')} value={contract.currency} />
              </dl>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-1">
              <CardTitle className="flex items-center gap-2 text-[13.5px]">
                <Users className="h-3.5 w-3.5 text-primary" />
                {t('detail.seatUtilization')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 pt-2">
              {utilization == null ? (
                <p className="text-[12.5px] text-muted-foreground">{t('detail.seatsUnknown')}</p>
              ) : (
                <>
                  <div className="flex items-end justify-between gap-2">
                    <p className="text-[22px] font-semibold leading-none tabular-nums">{utilization}%</p>
                    <p className="text-[12.5px] text-muted-foreground">
                      {contract.seats_used} / {contract.seats_purchased} {t('detail.seats').toLowerCase()}
                    </p>
                  </div>
                  <Progress
                    value={utilization}
                    tone={utilization < 60 ? 'danger' : utilization < 85 ? 'warning' : 'success'}
                  />
                  <p className="text-[11.5px] text-muted-foreground">
                    {contract.seats_purchased - (contract.seats_used ?? 0)} {t('detail.unusedSeats')}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1">
              <CardTitle className="flex items-center gap-2 text-[13.5px]">
                <Scale className="h-3.5 w-3.5 text-primary" />
                {t('detail.benchmark')}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-2">
              {!benchmark || annualPerSeat == null ? (
                <p className="text-[12.5px] text-muted-foreground">{t('detail.benchmarkNoData')}</p>
              ) : (
                <>
                  <dl>
                    <FieldRow
                      label={t('detail.benchmarkPerSeat')}
                      value={formatMoney(Math.round(annualPerSeat), contract.currency, locale)}
                    />
                    <FieldRow
                      label={t('detail.benchmarkMarket')}
                      value={formatMoney(benchmark.price_per_seat, contract.currency, locale)}
                    />
                    <FieldRow
                      label={t('detail.benchmarkSource')}
                      value={
                        <span className="flex flex-col items-end gap-0.5">
                          <Badge tone={benchmark.confidence === 'high' ? 'success' : benchmark.confidence === 'medium' ? 'warning' : 'neutral'}>
                            {benchmark.confidence}
                          </Badge>
                          <span className="max-w-[16rem] text-right text-[11px] font-normal text-muted-foreground">
                            {benchmark.source}
                          </span>
                        </span>
                      }
                    />
                  </dl>
                  {benchmarkDelta != null ? (
                    <p
                      className={`mt-2 text-[12px] font-medium ${benchmarkDelta > 5 ? 'text-danger' : benchmarkDelta < -5 ? 'text-success' : 'text-muted-foreground'}`}
                    >
                      {Math.abs(Math.round(benchmarkDelta))}%{' '}
                      {benchmarkDelta > 0 ? t('detail.benchmarkAbove') : t('detail.benchmarkBelow')}
                    </p>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="flex items-center gap-2 text-[13.5px]">
              <Layers className="h-3.5 w-3.5 text-primary" />
              {t('detail.alternatives')}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            {alternatives.length === 0 ? (
              <p className="text-[12.5px] text-muted-foreground">{t('detail.alternatives.empty')}</p>
            ) : (
              <ul className="divide-y divide-border">
                {alternatives.map((alternative) => (
                  <li key={alternative.id} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium">{alternative.alt_product}</p>
                      {alternative.notes ? (
                        <p className="text-[11.5px] text-muted-foreground">{alternative.notes}</p>
                      ) : null}
                    </div>
                    <p className="shrink-0 text-[13px] tabular-nums">
                      {formatMoney(alternative.alt_price_per_seat, contract.currency, locale)}
                      <span className="text-[11px] text-muted-foreground"> /{t('detail.seats').toLowerCase()}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {contract.notes ? (
          <Card>
            <CardHeader className="pb-1">
              <CardTitle className="text-[13.5px]">{t('detail.notes')}</CardTitle>
            </CardHeader>
            <CardContent className="pt-2">
              <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-foreground/90">{contract.notes}</p>
            </CardContent>
          </Card>
        ) : null}

        {contract.document_path ? (
          <Card>
            <CardHeader className="pb-1">
              <CardTitle className="text-[13.5px]">{t('import.source')}</CardTitle>
            </CardHeader>
            <CardContent className="pt-2">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-primary hover:underline"
                onClick={() =>
                  void documentUrl(contract.document_path!).then((url) => window.open(url, '_blank', 'noopener'))
                }
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {contract.document_name ?? t('import.openSource')}
              </button>
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-[13.5px]">{t('detail.history')}</CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            {contractEvents.length === 0 ? (
              <p className="text-[12.5px] text-muted-foreground">{t('detail.historyEmpty')}</p>
            ) : (
              <ul className="divide-y divide-border">
                {contractEvents.slice(0, 12).map((event) => (
                  <li key={event.id} className="flex items-start justify-between gap-3 py-1.5 text-[12.5px]">
                    <span>{t(`event.${event.type}` as 'event.contract.created')}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {formatDate(event.created_at.slice(0, 10), locale)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Strategy */}
        {activeNegotiation ? (
          <StrategyPanel contract={contract} negotiation={activeNegotiation} onDraft={() => undefined} />
        ) : (
          <Card>
            <CardHeader className="pb-2">
              <SectionHeading title={t('strategy.title')} description={t('strategy.subtitle')} />
            </CardHeader>
            <CardContent className="pt-0">
              <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-8 text-center">
                <p className="text-[13px] text-muted-foreground">{t('strategy.empty.body')}</p>
                <Button
                  onClick={() => {
                    void startNegotiation();
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {t('strategy.prepare')}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {activeNegotiation ? <DraftPanel contract={contract} negotiation={activeNegotiation} /> : null}

        {negotiations.length > 1 ? (
          <Card>
            <CardHeader className="pb-1">
              <CardTitle className="text-[13.5px]">{t('detail.negotiations')}</CardTitle>
            </CardHeader>
            <CardContent className="pt-2">
              <ul className="divide-y divide-border">
                {negotiations.map((negotiation) => (
                  <li key={negotiation.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-medium">
                        {t(`draft.negotiationStatus.${negotiation.status}` as const)}
                      </p>
                      <p className="text-[11.5px] text-muted-foreground">
                        {new Date(negotiation.created_at).toLocaleDateString(locale)}
                        {negotiation.tactics.length ? ` · ${negotiation.tactics.length} ${t('strategy.tactics').toLowerCase()}` : ''}
                      </p>
                    </div>
                    <div className="text-right text-[12.5px] tabular-nums">
                      {negotiation.savings_amount != null ? (
                        <span className="text-success">
                          +{formatMoney(negotiation.savings_amount, contract.currency, locale)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          {formatMoney(negotiation.target_price, contract.currency, locale)}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : null}

        <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-[11.5px] text-muted-foreground">
            {t('dash.fxNote')} · {formatMoney(Math.round(toEur(annual, contract.currency)), 'EUR', locale)}
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="text-danger hover:bg-danger/10 hover:text-danger"
            onClick={() => {
              if (window.confirm(t('detail.deleteConfirm'))) {
                void deleteContract(contract.id).then(() => navigate('/contracts'));
              }
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t('detail.delete')}
          </Button>
        </div>
      </div>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={t('detail.edit')} wide>
        <ContractForm
          initial={contractToInput(contract, vendorName(contract.vendor_id))}
          submitLabel={t('common.save')}
          onCancel={() => setEditOpen(false)}
          onSubmit={(input) => {
            void updateContract(contract.id, input).then(() => setEditOpen(false));
          }}
        />
      </Modal>
    </>
  );
}
