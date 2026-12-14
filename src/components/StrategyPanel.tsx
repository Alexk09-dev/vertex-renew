import { useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  Loader2,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingDown,
} from 'lucide-react';
import { prepareStrategy, TACTIC_TITLES } from '@/lib/ai';
import { useI18n } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import type { Contract, Negotiation, Strategy } from '@/lib/types';
import { cn, formatMoney } from '@/lib/utils';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Skeleton } from './ui/misc';

const LEVERAGE_TONE = {
  strong: 'success',
  medium: 'warning',
  weak: 'danger',
} as const;

export function StrategyPanel({
  contract,
  negotiation,
  onDraft,
}: {
  contract: Contract;
  negotiation: Negotiation;
  onDraft: () => void;
}) {
  const { t, lang, locale } = useI18n();
  const { benchFor, updateNegotiation, logEvent } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const hasStrategy = Boolean(negotiation.leverage);

  const strategy: Strategy | null = hasStrategy
    ? {
        leverage: negotiation.leverage!,
        leverage_reason: negotiation.leverage_reason ?? '',
        savings_range_low: negotiation.savings_low,
        savings_range_high: negotiation.savings_high,
        target_price: negotiation.target_price,
        walkaway_price: negotiation.walkaway_price,
        tactics: (negotiation.tactics as Strategy['tactics'][number]['id'][]).map((id, index) => ({
          id,
          title: TACTIC_TITLES[id]?.[lang] ?? id,
          reasoning: '',
          priority: (index + 1) as 1 | 2 | 3,
        })),
        summary: negotiation.strategy_summary ?? '',
        benchmark_note: '',
        recommended_action: '',
        honest_warning: null,
      }
    : null;

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await prepareStrategy({ contractId: contract.id, language: lang });
      await updateNegotiation(negotiation.id, {
        leverage: result.data.leverage,
        leverage_reason: result.data.leverage_reason,
        savings_low: result.data.savings_range_low,
        savings_high: result.data.savings_range_high,
        target_price: result.data.target_price,
        walkaway_price: result.data.walkaway_price,
        tactics: result.data.tactics.map((item) => item.id),
        strategy_summary: result.data.summary,
        original_price:
          contract.billing_cycle === 'monthly' ? contract.price_amount * 12 : contract.price_amount,
        status: negotiation.status === 'draft' ? 'awaiting_approval' : negotiation.status,
      });
      void logEvent('negotiation.prepared', {
        negotiation_id: negotiation.id,
        leverage: result.data.leverage,
        benchmark_rows: result.benchmarksUsed,
      });
    } catch {
      setError(t('strategy.error'));
    } finally {
      setBusy(false);
    }
  };

  const currency = contract.currency;

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3 pb-2">
        <div className="space-y-0.5">
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            {t('strategy.title')}
          </CardTitle>
          <p className="text-[12.5px] text-muted-foreground">{t('strategy.subtitle')}</p>
        </div>
        <Button size="sm" onClick={() => void run()} disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          {busy ? t('strategy.preparing') : hasStrategy ? t('strategy.reprepare') : t('strategy.prepare')}
        </Button>
      </CardHeader>

      <CardContent className="space-y-4 pt-2">
        {error ? (
          <p className="rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-[12.5px] text-danger">{error}</p>
        ) : null}

        {busy && !hasStrategy ? (
          <div className="space-y-2.5 py-1">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : null}

        {!hasStrategy && !busy ? (
          <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center">
            <p className="text-[13.5px] font-medium">{t('strategy.empty.title')}</p>
            <p className="mx-auto mt-1 max-w-sm text-[12.5px] text-muted-foreground">{t('strategy.empty.body')}</p>
          </div>
        ) : null}

        {strategy && !busy ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] font-medium text-muted-foreground">{t('strategy.leverage')}</span>
              <Badge tone={LEVERAGE_TONE[strategy.leverage]} className="text-[12px] uppercase">
                {t(`strategy.${strategy.leverage}`)}
              </Badge>
              <span className="text-[12.5px] text-muted-foreground">{negotiation.leverage_reason}</span>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted-foreground">
                  <TrendingDown className="h-3.5 w-3.5" />
                  {t('strategy.savingsRange')}
                </p>
                <p className="mt-1 text-[15px] font-semibold tabular-nums">
                  {strategy.savings_range_low != null && strategy.savings_range_high != null
                    ? `${formatMoney(strategy.savings_range_low, currency, locale)} – ${formatMoney(strategy.savings_range_high, currency, locale)}`
                    : t('strategy.noData')}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted-foreground">
                  <Target className="h-3.5 w-3.5" />
                  {t('strategy.target')}
                </p>
                <p className="mt-1 text-[15px] font-semibold tabular-nums">
                  {formatMoney(strategy.target_price, currency, locale)}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted-foreground">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {t('strategy.walkaway')}
                </p>
                <p className="mt-1 text-[15px] font-semibold tabular-nums">
                  {formatMoney(strategy.walkaway_price, currency, locale)}
                </p>
              </div>
            </div>

            {strategy.target_price != null &&
            strategy.target_price > (contract.billing_cycle === 'monthly' ? contract.price_amount * 12 : contract.price_amount) ? (
              <p className="flex items-start gap-1.5 text-[12px] text-warning">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {t('strategy.targetExceeds')}
              </p>
            ) : null}

            {strategy.summary ? (
              <p className="text-[13px] leading-relaxed text-foreground/90">{strategy.summary}</p>
            ) : null}

            {strategy.tactics.length ? (
              <div>
                <p className="mb-1.5 text-[12px] font-medium text-muted-foreground">{t('strategy.tactics')}</p>
                <ol className="space-y-1.5">
                  {strategy.tactics.map((tactic) => (
                    <li
                      key={tactic.id}
                      className="flex items-start gap-2.5 rounded-lg border border-border bg-card px-3 py-2"
                    >
                      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-semibold text-accent-foreground">
                        {tactic.priority}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[13px] font-medium">{t(`tactic.${tactic.id}`)}</span>
                        {tactic.reasoning ? (
                          <span className="mt-0.5 block text-[12px] leading-snug text-muted-foreground">
                            {tactic.reasoning}
                          </span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}

            {strategy.leverage === 'weak' && negotiation.leverage ? (
              <div className="rounded-lg border border-warning/40 bg-warning/5 px-3 py-2.5">
                <p className="flex items-center gap-1.5 text-[12px] font-semibold text-warning">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {t('strategy.honestWarning')}
                </p>
                <p className="mt-1 text-[12.5px] leading-snug text-foreground/90">
                  {t('strategy.leverage')} {t('strategy.weak').toLowerCase()} —{' '}
                  {negotiation.strategy_summary ?? negotiation.leverage_reason}
                </p>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <p className="max-w-lg text-[11.5px] text-muted-foreground">
                {benchFor(contract)
                  ? `${t('detail.benchmarkMarket')}: ${formatMoney(benchFor(contract)!.price_per_seat, contract.currency, locale)} / ${t('detail.seats').toLowerCase()} — ${benchFor(contract)!.source}`
                  : t('detail.benchmarkNoData')}
              </p>
              <Button size="sm" variant="outline" onClick={onDraft}>
                {t('strategy.draft')}
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
