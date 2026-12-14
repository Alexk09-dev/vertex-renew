import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, FileUp, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { PageHeader } from '@/components/AppShell';
import { ContractForm, emptyContractInput } from '@/components/ContractForm';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { EmptyState, Modal } from '@/components/ui/misc';
import { useI18n } from '@/lib/i18n';
import { useRouter } from '@/lib/router';
import { useStore } from '@/lib/store';
import type { ContractStatus } from '@/lib/types';
import {
  annualValue,
  cn,
  daysToEnd,
  daysToNoticeDeadline,
  effectiveStatus,
  formatDate,
  formatMoney,
  noticeDeadline,
  seatUtilization,
} from '@/lib/utils';

const STATUS_TONE: Record<ContractStatus, 'primary' | 'warning' | 'success' | 'neutral' | 'danger'> = {
  active: 'primary',
  negotiating: 'warning',
  renewed: 'success',
  cancelled: 'neutral',
  expired: 'danger',
};

export function StatusBadge({ status }: { status: ContractStatus }) {
  const { t } = useI18n();
  return <Badge tone={STATUS_TONE[status]}>{t(`status.${status}`)}</Badge>;
}

export function ContractsPage() {
  const { t, locale } = useI18n();
  const { navigate, query } = useRouter();
  const { db, vendorName, addContract } = useStore();

  const [search, setSearch] = useState('');
  const [vendorFilter, setVendorFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ContractStatus>('all');
  const [expiryFilter, setExpiryFilter] = useState<'any' | '60' | '120' | '180' | 'ended'>('any');
  const [showFilters, setShowFilters] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    if (query.get('new') === '1') setAddOpen(true);
  }, [query]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return db.contracts
      .filter((contract) => {
        const vendor = vendorName(contract.vendor_id);
        if (needle && !`${vendor} ${contract.product}`.toLowerCase().includes(needle)) return false;
        if (vendorFilter !== 'all' && contract.vendor_id !== vendorFilter) return false;
        if (statusFilter !== 'all' && effectiveStatus(contract) !== statusFilter) return false;
        if (expiryFilter !== 'any') {
          const days = daysToNoticeDeadline(contract.end_date, contract.notice_days);
          if (expiryFilter === 'ended' && daysToEnd(contract.end_date) >= 0) return false;
          if (expiryFilter === '60' && (days < 0 || days > 60)) return false;
          if (expiryFilter === '120' && (days < 0 || days > 120)) return false;
          if (expiryFilter === '180' && (days < 0 || days > 180)) return false;
        }
        return true;
      })
      .sort((a, b) => daysToNoticeDeadline(a.end_date, a.notice_days) - daysToNoticeDeadline(b.end_date, b.notice_days));
  }, [db.contracts, expiryFilter, search, statusFilter, vendorFilter, vendorName]);

  const resetFilters = () => {
    setSearch('');
    setVendorFilter('all');
    setStatusFilter('all');
    setExpiryFilter('any');
  };

  const filtersActive = search !== '' || vendorFilter !== 'all' || statusFilter !== 'all' || expiryFilter !== 'any';

  return (
    <>
      <PageHeader
        title={t('contracts.title')}
        subtitle={t('contracts.subtitle')}
        action={
          <>
            <Button variant="outline" size="sm" onClick={() => navigate('/import')}>
              <FileUp className="h-3.5 w-3.5" />
              {t('contracts.import')}
            </Button>
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              {t('contracts.add')}
            </Button>
          </>
        }
      />

      <Card className="mb-4 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('contracts.search')}
              className="pl-8"
              aria-label={t('contracts.search')}
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            className="lg:hidden"
            onClick={() => setShowFilters((value) => !value)}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {t('contracts.filters')}
          </Button>
          <div className={cn('flex flex-wrap items-center gap-2', showFilters ? 'flex' : 'hidden lg:flex')}>
            <Select
              value={vendorFilter}
              onChange={(event) => setVendorFilter(event.target.value)}
              aria-label={t('contracts.filter.vendor')}
              className="w-auto min-w-[9rem]"
            >
              <option value="all">{t('contracts.filter.all')}</option>
              {db.vendors
                .slice()
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((vendor) => (
                  <option key={vendor.id} value={vendor.id}>
                    {vendor.name}
                  </option>
                ))}
            </Select>
            <Select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
              aria-label={t('contracts.filter.status')}
              className="w-auto min-w-[8rem]"
            >
              <option value="all">{t('contracts.filter.all')}</option>
              <option value="active">{t('status.active')}</option>
              <option value="negotiating">{t('status.negotiating')}</option>
              <option value="renewed">{t('status.renewed')}</option>
              <option value="cancelled">{t('status.cancelled')}</option>
              <option value="expired">{t('status.expired')}</option>
            </Select>
            <Select
              value={expiryFilter}
              onChange={(event) => setExpiryFilter(event.target.value as typeof expiryFilter)}
              aria-label={t('contracts.filter.expiry')}
              className="w-auto min-w-[9rem]"
            >
              <option value="any">{t('contracts.filter.any')}</option>
              <option value="60">{t('contracts.filter.days60')}</option>
              <option value="120">{t('contracts.filter.days120')}</option>
              <option value="180">{t('contracts.filter.days180')}</option>
              <option value="ended">{t('contracts.filter.expired')}</option>
            </Select>
            {filtersActive ? (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                {t('contracts.clear')}
              </Button>
            ) : null}
          </div>
        </div>
      </Card>

      {db.contracts.length === 0 ? (
        <EmptyState
          icon={<FileUp className="h-5 w-5" />}
          title={t('contracts.empty.title')}
          body={t('contracts.empty.body')}
          action={<Button onClick={() => navigate('/import')}>{t('contracts.empty.cta')}</Button>}
          secondary={
            <Button variant="outline" onClick={() => setAddOpen(true)}>
              {t('contracts.empty.secondary')}
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t('common.none')}
          body={t('contracts.search')}
          action={
            <Button variant="outline" onClick={resetFilters}>
              {t('contracts.clear')}
            </Button>
          }
        />
      ) : (
        <>
          <p className="mb-2 text-[12px] text-muted-foreground">
            {filtered.length} {t('contracts.count')}
          </p>

          {/* Desktop table */}
          <Card className="hidden overflow-hidden lg:block">
            <div className="table-wrap">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-border bg-muted/40 text-[11.5px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">{t('contracts.col.vendor')}</th>
                    <th className="px-4 py-2.5 text-right font-medium">{t('contracts.col.annual')}</th>
                    <th className="px-4 py-2.5 font-medium">{t('contracts.col.seats')}</th>
                    <th className="px-4 py-2.5 font-medium">{t('contracts.col.notice')}</th>
                    <th className="px-4 py-2.5 font-medium">{t('contracts.col.end')}</th>
                    <th className="px-4 py-2.5 font-medium">{t('contracts.col.status')}</th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((contract) => {
                    const days = daysToNoticeDeadline(contract.end_date, contract.notice_days);
                    const utilization = seatUtilization(contract.seats_purchased, contract.seats_used);
                    return (
                      <tr
                        key={contract.id}
                        className="cursor-pointer transition-colors hover:bg-muted/40"
                        onClick={() => navigate(`/contracts/${contract.id}`)}
                      >
                        <td className="px-4 py-3">
                          <div className="font-medium">{vendorName(contract.vendor_id)}</div>
                          <div className="text-[12px] text-muted-foreground">{contract.product}</div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <div>{formatMoney(contract.price_amount, contract.currency, locale)}</div>
                          <div className="text-[11.5px] text-muted-foreground">
                            {contract.billing_cycle === 'monthly' ? t('cycle.monthly') : t('cycle.annual')}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="tabular-nums">
                            {contract.seats_purchased}
                            {utilization != null ? (
                              <span className="text-muted-foreground"> · {utilization}%</span>
                            ) : null}
                          </div>
                          <div className="text-[11.5px] text-muted-foreground">
                            {formatMoney(annualValue(contract.price_amount, contract.billing_cycle), contract.currency, locale)}/r
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[12px] font-medium tabular-nums',
                              days < 0
                                ? 'bg-danger/10 text-danger'
                                : days <= 30
                                  ? 'bg-danger/10 text-danger'
                                  : days <= 60
                                    ? 'bg-warning/10 text-warning'
                                    : 'text-muted-foreground'
                            )}
                          >
                            {days < 0 ? t('dash.actions.overdue') : `T-${days}`}
                          </span>
                          <div className="mt-0.5 text-[11.5px] text-muted-foreground">
                            {formatDate(noticeDeadline(contract.end_date, contract.notice_days).toISOString().slice(0, 10), locale)}
                          </div>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-muted-foreground">
                          {formatDate(contract.end_date, locale)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={effectiveStatus(contract)} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <ArrowUpRight className="ml-auto h-3.5 w-3.5 text-muted-foreground" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile cards */}
          <div className="space-y-2 lg:hidden">
            {filtered.map((contract) => {
              const days = daysToNoticeDeadline(contract.end_date, contract.notice_days);
              const utilization = seatUtilization(contract.seats_purchased, contract.seats_used);
              return (
                <Card
                  key={contract.id}
                  className="cursor-pointer p-3.5 transition-colors hover:border-primary/40"
                  onClick={() => navigate(`/contracts/${contract.id}`)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-medium">{vendorName(contract.vendor_id)}</p>
                      <p className="truncate text-[12px] text-muted-foreground">{contract.product}</p>
                    </div>
                    <StatusBadge status={effectiveStatus(contract)} />
                  </div>
                  <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px]">
                    <div>
                      <dt className="text-muted-foreground">{t('contracts.col.annual')}</dt>
                      <dd className="tabular-nums font-medium">
                        {formatMoney(annualValue(contract.price_amount, contract.billing_cycle), contract.currency, locale)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t('contracts.col.seats')}</dt>
                      <dd className="tabular-nums">
                        {contract.seats_purchased}
                        {utilization != null ? ` · ${utilization}%` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t('contracts.col.notice')}</dt>
                      <dd
                        className={cn(
                          'tabular-nums font-medium',
                          days < 0 ? 'text-danger' : days <= 30 ? 'text-danger' : days <= 60 ? 'text-warning' : ''
                        )}
                      >
                        {days < 0 ? t('dash.actions.overdue') : `T-${days}`}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t('contracts.col.end')}</dt>
                      <dd className="tabular-nums">{formatDate(contract.end_date, locale)}</dd>
                    </div>
                  </dl>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <Modal
        open={addOpen}
        onClose={() => {
          setAddOpen(false);
          if (query.get('new') === '1') navigate('/contracts', { replace: true });
        }}
        title={t('contracts.add')}
        description={t('contracts.subtitle')}
        wide
      >
        <ContractForm
          initial={emptyContractInput()}
          submitLabel={t('common.save')}
          onCancel={() => setAddOpen(false)}
          onSubmit={(input) => {
            void (async () => {
              const contract = await addContract({ ...input, source: 'manual' });
              setAddOpen(false);
              navigate(`/contracts/${contract.id}`);
            })();
          }}
        />
      </Modal>
    </>
  );
}
