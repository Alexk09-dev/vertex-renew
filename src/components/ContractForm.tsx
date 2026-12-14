import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useStore, type ContractInput } from '@/lib/store';
import type { Contract } from '@/lib/types';
import { annualValue, formatMoney, toISODate, today, noticeDeadline } from '@/lib/utils';
import { Button } from './ui/button';
import { Field, Input, Select, Textarea } from './ui/input';

const CATEGORIES = [
  'productivity',
  'crm',
  'design',
  'communication',
  'marketing',
  'devtools',
  'storage',
  'analytics',
  'hr',
];

export function emptyContractInput(): ContractInput {
  const start = today();
  const end = new Date(start.getFullYear() + 1, start.getMonth(), start.getDate());
  return {
    vendor_name: '',
    vendor_website: '',
    category: 'productivity',
    product: '',
    price_amount: 0,
    currency: 'EUR',
    billing_cycle: 'annual',
    seats_purchased: 0,
    seats_used: null,
    start_date: toISODate(start),
    end_date: toISODate(end),
    notice_days: 30,
    auto_renew: true,
    price_increase_cap_percent: null,
    notes: '',
    status: 'active',
    source: 'manual',
  };
}

export function contractToInput(contract: Contract, vendorName: string): ContractInput {
  return {
    vendor_name: vendorName,
    vendor_website: '',
    category: 'productivity',
    product: contract.product,
    price_amount: contract.price_amount,
    currency: contract.currency,
    billing_cycle: contract.billing_cycle,
    seats_purchased: contract.seats_purchased,
    seats_used: contract.seats_used,
    start_date: contract.start_date,
    end_date: contract.end_date,
    notice_days: contract.notice_days,
    auto_renew: contract.auto_renew,
    price_increase_cap_percent: contract.price_increase_cap_percent,
    notes: contract.notes ?? '',
    status: contract.status,
    source: contract.source,
  };
}

export function ContractForm({
  initial,
  onSubmit,
  onCancel,
  submitLabel,
}: {
  initial: ContractInput;
  onSubmit: (input: ContractInput) => void;
  onCancel: () => void;
  submitLabel: string;
}) {
  const { t, locale } = useI18n();
  const { db } = useStore();
  const [form, setForm] = useState<ContractInput>(initial);
  const [error, setError] = useState('');

  const set = <K extends keyof ContractInput>(key: K, value: ContractInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = () => {
    if (!form.vendor_name.trim() || !form.product.trim() || !form.price_amount || !form.end_date) {
      setError(t('import.required'));
      return;
    }
    onSubmit({ ...form, notes: form.notes?.trim() ? form.notes : null });
  };

  const deadline = form.end_date ? noticeDeadline(form.end_date, form.notice_days) : null;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('contracts.filter.vendor')}>
          <Input
            value={form.vendor_name}
            onChange={(event) => set('vendor_name', event.target.value)}
            list="vendor-suggestions"
            placeholder="Slack"
          />
          <datalist id="vendor-suggestions">
            {db.vendors.map((vendor) => (
              <option key={vendor.id} value={vendor.name} />
            ))}
          </datalist>
        </Field>
        <Field label={t('detail.pricing')}>
          <Input
            value={form.product}
            onChange={(event) => set('product', event.target.value)}
            placeholder="Business+"
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('detail.annualValue')}>
          <Input
            type="number"
            min={0}
            step="0.01"
            value={form.price_amount || ''}
            onChange={(event) => set('price_amount', Number(event.target.value))}
          />
        </Field>
        <Field label={t('common.currency')}>
          <Select
            value={form.currency}
            onChange={(event) => set('currency', event.target.value as ContractInput['currency'])}
          >
            <option value="EUR">EUR</option>
            <option value="USD">USD</option>
          </Select>
        </Field>
        <Field label={t('contracts.col.annual')}>
          <Select
            value={form.billing_cycle}
            onChange={(event) => set('billing_cycle', event.target.value as ContractInput['billing_cycle'])}
          >
            <option value="annual">{t('cycle.annual')}</option>
            <option value="monthly">{t('cycle.monthly')}</option>
          </Select>
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('detail.seatsPurchased')}>
          <Input
            type="number"
            min={0}
            value={form.seats_purchased || ''}
            onChange={(event) => set('seats_purchased', Number(event.target.value))}
          />
        </Field>
        <Field label={t('detail.seatsUsed')} hint={t('detail.seatsUnknown')}>
          <Input
            type="number"
            min={0}
            value={form.seats_used ?? ''}
            onChange={(event) =>
              set('seats_used', event.target.value === '' ? null : Number(event.target.value))
            }
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('detail.startDate')}>
          <Input
            type="date"
            value={form.start_date}
            onChange={(event) => set('start_date', event.target.value)}
          />
        </Field>
        <Field label={t('detail.endDate')}>
          <Input type="date" value={form.end_date} onChange={(event) => set('end_date', event.target.value)} />
        </Field>
        <Field
          label={t('detail.noticeDays')}
          hint={deadline ? `${t('detail.noticeDeadline')}: ${deadline.toLocaleDateString(locale)}` : undefined}
        >
          <Input
            type="number"
            min={0}
            value={form.notice_days}
            onChange={(event) => set('notice_days', Number(event.target.value))}
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('detail.priceCap')} hint={t('common.none')}>
          <Input
            type="number"
            min={0}
            max={100}
            placeholder="—"
            value={form.price_increase_cap_percent ?? ''}
            onChange={(event) =>
              set(
                'price_increase_cap_percent',
                event.target.value === '' ? null : Number(event.target.value)
              )
            }
          />
        </Field>
        <Field label={t('detail.autoRenew')}>
          <Select
            value={form.auto_renew ? 'yes' : 'no'}
            onChange={(event) => set('auto_renew', event.target.value === 'yes')}
          >
            <option value="yes">{t('detail.yes')}</option>
            <option value="no">{t('detail.no')}</option>
          </Select>
        </Field>
        <Field label={t('contracts.filter.status')}>
          <Select
            value={form.status}
            onChange={(event) => set('status', event.target.value as ContractInput['status'])}
          >
            <option value="active">{t('status.active')}</option>
            <option value="negotiating">{t('status.negotiating')}</option>
            <option value="renewed">{t('status.renewed')}</option>
            <option value="cancelled">{t('status.cancelled')}</option>
          </Select>
        </Field>
      </div>

      <Field
        label={t('detail.notes')}
        hint={form.price_amount
          ? `${t('detail.annualValue')}: ${formatMoney(annualValue(form.price_amount, form.billing_cycle), form.currency, locale)}`
          : undefined}
      >
        <Textarea
          rows={3}
          value={form.notes ?? ''}
          onChange={(event) => set('notes', event.target.value)}
          placeholder="…"
        />
      </Field>

      {error ? <p className="text-[12.5px] text-danger">{error}</p> : null}

      <div className="flex justify-end gap-2 pt-1">
        <Button variant="outline" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button onClick={submit}>{submitLabel}</Button>
      </div>
    </div>
  );
}
