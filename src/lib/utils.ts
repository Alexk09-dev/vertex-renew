import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

export function today(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function parseDate(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function noticeDeadline(endDate: string, noticeDays: number): Date {
  return addDays(parseDate(endDate), -noticeDays);
}

export function daysToNoticeDeadline(endDate: string, noticeDays: number): number {
  return daysBetween(today(), noticeDeadline(endDate, noticeDays));
}

export function daysToEnd(endDate: string): number {
  return daysBetween(today(), parseDate(endDate));
}

/** Expired means: no auto-renew and the end date is in the past. */
export function effectiveStatus<
  T extends { status: string; auto_renew?: boolean; end_date?: string }
>(contract: T): T['status'] {
  if (
    (contract.status === 'active' || contract.status === 'renewed') &&
    contract.auto_renew === false &&
    contract.end_date &&
    daysToEnd(contract.end_date) < 0
  ) {
    return 'expired' as T['status'];
  }
  return contract.status;
}

export type Urgency = 'red' | 'orange' | 'green';

export function urgencyOf(daysToNotice: number): Urgency {
  if (daysToNotice <= 30) return 'red';
  if (daysToNotice <= 60) return 'orange';
  return 'green';
}

/** Fixed reference rates used only to add different currencies into one total. */
export const FX_RATES: Record<string, number> = { EUR: 1, USD: 0.92, CZK: 0.04, GBP: 1.17 };

export function toEur(amount: number, currency: string): number {
  return amount * (FX_RATES[currency] ?? 1);
}

/** Annualized value of a contract, in the contract currency. */
export function annualValue(price: number, cycle: 'monthly' | 'annual'): number {
  return cycle === 'monthly' ? price * 12 : price;
}

export function seatUtilization(purchased: number, used: number | null): number | null {
  if (used == null || !purchased) return null;
  return Math.min(100, Math.round((used / purchased) * 100));
}

export function formatMoney(
  amount: number | null | undefined,
  currency = 'EUR',
  locale = 'sk-SK'
): string {
  if (amount == null || Number.isNaN(amount)) return '—';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function formatDate(value: string | null | undefined, locale = 'sk-SK'): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parseDate(value));
}

export function monthLabel(date: Date, locale = 'sk-SK'): string {
  return new Intl.DateTimeFormat(locale, { month: 'short' }).format(date);
}

export function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
