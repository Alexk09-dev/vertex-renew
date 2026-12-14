import { useMemo, useState } from 'react';
import { Calculator, Download, PiggyBank, ReceiptText, TrendingDown } from 'lucide-react';
import { PageHeader } from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/misc';
import { useI18n } from '@/lib/i18n';
import { useRouter } from '@/lib/router';
import { useStore } from '@/lib/store';
import { annualValue, formatDate, formatMoney, toEur } from '@/lib/utils';
import { downloadFile, toCsv } from '@/lib/csv';

export function SavingsPage() {
  const { t, locale } = useI18n();
  const { navigate } = useRouter();
  const { db, vendorName } = useStore();

  const closed = useMemo(
    () =>
      db.negotiations
        .filter((negotiation) => negotiation.status === 'closed' && negotiation.final_price != null)
        .sort((a, b) => (b.closed_at ?? '').localeCompare(a.closed_at ?? '')),
    [db.negotiations]
  );

  const currencyOf = (contractId: string) =>
    db.contracts.find((item) => item.id === contractId)?.currency ?? 'EUR';

  const total = closed.reduce(
    (sum, negotiation) =>
      sum + toEur(negotiation.savings_amount ?? 0, currencyOf(negotiation.contract_id)),
    0
  );
  const originalTotal = closed.reduce(
    (sum, negotiation) => sum + toEur(negotiation.original_price, currencyOf(negotiation.contract_id)),
    0
  );
  const avg = closed.length ? total / closed.length : 0;
  const rate = originalTotal > 0 ? (total / originalTotal) * 100 : 0;

  const open = db.negotiations.filter((negotiation) => negotiation.status !== 'closed');
  const pipeline = open.reduce(
    (sum, negotiation) => sum + toEur(negotiation.savings_high ?? 0, currencyOf(negotiation.contract_id)),
    0
  );

  const [feeRate, setFeeRate] = useState((db.company as { fee_rate?: number }).fee_rate ?? 20);
  const fee = Math.round((total * feeRate) / 100);

  const exportCsv = () => {
    const rows: unknown[][] = [
      ['contract', 'vendor', 'product', 'closed_at', 'original_annual', 'final_annual', 'savings', 'currency'],
      ...closed.map((negotiation) => {
        const contract = db.contracts.find((item) => item.id === negotiation.contract_id);
        return [
          negotiation.contract_id,
          contract ? vendorName(contract.vendor_id) : '',
          contract?.product ?? '',
          negotiation.closed_at ?? '',
          negotiation.original_price,
          negotiation.final_price != null
            ? annualValue(negotiation.final_price, contract?.billing_cycle ?? 'annual')
            : '',
          negotiation.savings_amount ?? 0,
          contract?.currency ?? 'EUR',
        ];
      }),
    ];
    downloadFile(`vertex-renew-savings-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows));
  };

  const currency = (contractId: string) => {
    const contract = db.contracts.find((item) => item.id === contractId);
    return contract?.currency ?? 'EUR';
  };
  const contractLabel = (contractId: string) => {
    const contract = db.contracts.find((item) => item.id === contractId);
    if (!contract) return '—';
    return `${vendorName(contract.vendor_id)} · ${contract.product}`;
  };

  const kpis = [
    { label: t('savings.total'), value: formatMoney(Math.round(total), 'EUR', locale), hint: t('savings.totalHint'), icon: PiggyBank, tone: 'success' },
    { label: t('savings.count'), value: String(closed.length), hint: t('savings.rateHint'), icon: ReceiptText, tone: 'primary' },
    { label: t('savings.avg'), value: formatMoney(Math.round(avg), 'EUR', locale), hint: t('savings.avgHint'), icon: TrendingDown, tone: 'neutral' },
    { label: t('savings.rate'), value: `${Math.round(rate)} %`, hint: t('savings.rateHint'), icon: Calculator, tone: 'neutral' },
  ];

  return (
    <>
      <PageHeader
        title={t('savings.title')}
        subtitle={t('savings.subtitle')}
        action={
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={closed.length === 0}>
            <Download className="h-3.5 w-3.5" />
            {t('savings.export')}
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="flex flex-col gap-1.5 py-4">
                <div className="flex items-start justify-between">
                  <span className="text-[12.5px] font-medium text-muted-foreground">{kpi.label}</span>
                  <span
                    className={
                      kpi.tone === 'success'
                        ? 'grid h-7 w-7 place-items-center rounded-md bg-success/10 text-success'
                        : kpi.tone === 'primary'
                          ? 'grid h-7 w-7 place-items-center rounded-md bg-accent text-accent-foreground'
                          : 'grid h-7 w-7 place-items-center rounded-md bg-muted text-muted-foreground'
                    }
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="text-[24px] font-semibold leading-none tracking-tight tabular-nums">{kpi.value}</p>
                <p className="text-[11.5px] leading-snug text-muted-foreground">{kpi.hint}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-[13.5px]">{t('savings.table')}</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {closed.length === 0 ? (
              <EmptyState
                icon={<PiggyBank className="h-5 w-5" />}
                title={t('savings.total')}
                body={t('savings.empty')}
                action={<Button onClick={() => navigate('/contracts')}>{t('savings.emptyCta')}</Button>}
              />
            ) : (
              <div className="-mx-5 overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-y border-border bg-muted/40 text-[11.5px] uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-5 py-2 font-medium">{t('savings.col.contract')}</th>
                      <th className="px-3 py-2 text-right font-medium">{t('savings.col.original')}</th>
                      <th className="px-3 py-2 text-right font-medium">{t('savings.col.final')}</th>
                      <th className="px-3 py-2 text-right font-medium">{t('savings.col.savings')}</th>
                      <th className="px-5 py-2 font-medium">{t('savings.col.closed')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {closed.map((negotiation) => {
                      const code = currency(negotiation.contract_id);
                      return (
                        <tr
                          key={negotiation.id}
                          className="cursor-pointer hover:bg-muted/40"
                          onClick={() => navigate(`/contracts/${negotiation.contract_id}`)}
                        >
                          <td className="px-5 py-2.5">
                            <span className="block font-medium">{contractLabel(negotiation.contract_id)}</span>
                            <span className="text-[11.5px] text-muted-foreground">
                              {negotiation.tactics.length} {t('strategy.tactics').toLowerCase()}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                            {formatMoney(negotiation.original_price, code, locale)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {formatMoney(
                              negotiation.final_price != null
                                ? annualValue(
                                    negotiation.final_price,
                                    db.contracts.find((item) => item.id === negotiation.contract_id)?.billing_cycle ?? 'annual'
                                  )
                                : null,
                              code,
                              locale
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-medium tabular-nums text-success">
                            +{formatMoney(negotiation.savings_amount, code, locale)}
                          </td>
                          <td className="px-5 py-2.5 text-[12px] text-muted-foreground">
                            {negotiation.closed_at ? formatDate(negotiation.closed_at.slice(0, 10), locale) : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-[13.5px]">
                <Calculator className="h-3.5 w-3.5 text-primary" />
                {t('savings.fee.title')}
              </CardTitle>
              <p className="text-[12px] text-muted-foreground">{t('savings.fee.subtitle')}</p>
            </CardHeader>
            <CardContent className="space-y-3 pt-1">
              <div className="grid grid-cols-2 gap-3">
                <Field label={`${t('savings.fee.rate')} (%)`}>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={feeRate}
                    onChange={(event) => setFeeRate(Number(event.target.value))}
                  />
                </Field>
                <Field label={t('savings.fee.base')}>
                  <Input value={formatMoney(Math.round(total), 'EUR', locale)} readOnly className="bg-muted/40" />
                </Field>
              </div>
              <div className="rounded-lg border border-primary/25 bg-accent/50 px-4 py-3">
                <p className="text-[11.5px] font-medium uppercase tracking-wide text-accent-foreground">
                  {t('savings.fee.result')}
                </p>
                <p className="mt-0.5 text-[22px] font-semibold tabular-nums text-accent-foreground">
                  {formatMoney(fee, 'EUR', locale)}
                </p>
                <p className="mt-1 text-[11px] text-accent-foreground/80">{t('savings.fee.note')}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-[13.5px]">{t('savings.openNegotiations')}</CardTitle>
            </CardHeader>
            <CardContent className="pt-1">
              <div className="flex items-end justify-between gap-2">
                <p className="text-[24px] font-semibold leading-none tabular-nums">
                  {formatMoney(Math.round(pipeline), 'EUR', locale)}
                </p>
                <Badge tone="warning">{open.length}</Badge>
              </div>
              <p className="mt-1 text-[11.5px] text-muted-foreground">{t('savings.pipeline')}</p>
              <ul className="mt-3 space-y-1.5">
                {open.slice(0, 4).map((negotiation) => (
                  <li key={negotiation.id}>
                    <button
                      type="button"
                      onClick={() => navigate(`/contracts/${negotiation.contract_id}`)}
                      className="flex w-full items-center justify-between gap-2 rounded-md border border-border px-2.5 py-1.5 text-left text-[12px] transition-colors hover:bg-muted/50"
                    >
                      <span className="min-w-0 truncate">{contractLabel(negotiation.contract_id)}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {formatMoney(negotiation.savings_high, currency(negotiation.contract_id), locale)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
