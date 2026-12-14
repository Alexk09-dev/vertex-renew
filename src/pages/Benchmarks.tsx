import { useMemo, useRef, useState } from 'react';
import { BarChart3, Loader2, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { PageHeader } from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/input';
import { EmptyState, Modal } from '@/components/ui/misc';
import { useI18n } from '@/lib/i18n';
import { parseCsv } from '@/lib/csv';
import { useStore, type BenchmarkInput } from '@/lib/store';
import type { Benchmark } from '@/lib/types';
import { formatDate, formatMoney } from '@/lib/utils';

const EMPTY: BenchmarkInput = {
  product: '',
  tier: '',
  company_size_bucket: '51-200',
  price_per_seat: 0,
  currency: 'EUR',
  source: '',
  confidence: 'medium',
  notes: null,
};

export function BenchmarksPage() {
  const { t, locale } = useI18n();
  const { db, addBenchmark, updateBenchmark, deleteBenchmark } = useStore();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Benchmark | null>(null);
  const [form, setForm] = useState<BenchmarkInput>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [importNote, setImportNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY);
    setError('');
    setOpen(true);
  };

  const openEdit = (benchmark: Benchmark) => {
    setEditing(benchmark);
    setForm({
      product: benchmark.product,
      tier: benchmark.tier,
      company_size_bucket: benchmark.company_size_bucket,
      price_per_seat: benchmark.price_per_seat,
      currency: benchmark.currency,
      source: benchmark.source,
      confidence: benchmark.confidence,
      notes: benchmark.notes,
    });
    setError('');
    setOpen(true);
  };

  const save = async () => {
    if (!form.product.trim() || !form.source.trim() || form.price_per_seat <= 0) {
      setError(t('bench.required'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (editing) await updateBenchmark(editing.id, form);
      else await addBenchmark(form);
      setOpen(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  const importCsv = async (file: File) => {
    setImportNote('');
    try {
      const rows = parseCsv(await file.text());
      if (rows.length < 2) throw new Error('empty');
      const header = rows[0].map((cell) => cell.trim().toLowerCase());
      const column = (name: string[]) => header.findIndex((cell) => name.some((alias) => cell.includes(alias)));
      const productCol = column(['product', 'produkt', 'vendor', 'dodavatel']);
      const tierCol = column(['tier', 'plan']);
      const bucketCol = column(['bucket', 'size', 'velkost']);
      const priceCol = column(['price', 'cena', 'seat']);
      const currencyCol = column(['currency', 'mena']);
      const sourceCol = column(['source', 'zdroj']);
      const confidenceCol = column(['confidence', 'istota']);
      if (productCol < 0 || priceCol < 0 || sourceCol < 0) throw new Error('columns');

      let imported = 0;
      let skipped = 0;
      for (const row of rows.slice(1)) {
        const price = Number((row[priceCol] ?? '').replace(',', '.').replace(/[^\d.\-]/g, ''));
        const product = (row[productCol] ?? '').trim();
        const source = (row[sourceCol] ?? '').trim();
        if (!product || !source || !Number.isFinite(price) || price <= 0) {
          skipped += 1;
          continue;
        }
        const bucket = row[bucketCol] ?? '';
        const confidence = (row[confidenceCol] ?? '').trim().toLowerCase();
        await addBenchmark({
          product,
          tier: tierCol >= 0 ? (row[tierCol] ?? '').trim() : '',
          company_size_bucket: bucket === '10-50' || bucket === '201-1000' ? bucket : '51-200',
          price_per_seat: price,
          currency: ((row[currencyCol] ?? 'EUR').toUpperCase() as Benchmark['currency']) || 'EUR',
          source,
          confidence: confidence === 'low' || confidence === 'high' ? confidence : 'medium',
          notes: null,
        });
        imported += 1;
      }
      setImportNote(`${t('bench.imported')}: ${imported}. ${t('bench.skipped')}: ${skipped}.`);
    } catch {
      setImportNote(t('bench.importFailed'));
    }
  };

  const grouped = useMemo(
    () =>
      db.benchmarks
        .slice()
        .sort((a, b) => a.product.localeCompare(b.product) || a.company_size_bucket.localeCompare(b.company_size_bucket)),
    [db.benchmarks]
  );

  return (
    <>
      <PageHeader
        title={t('bench.title')}
        subtitle={t('bench.subtitle')}
        action={
          <>
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <Upload className="h-3.5 w-3.5" />
              {t('bench.import')}
            </Button>
            <Button size="sm" onClick={openNew}>
              <Plus className="h-3.5 w-3.5" />
              {t('bench.add')}
            </Button>
          </>
        }
      />
      <input
        ref={fileRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void importCsv(file);
        }}
      />

      <div className="mb-4 rounded-lg border border-border bg-muted/30 px-3.5 py-2.5 text-[12px] text-muted-foreground">
        {t('bench.intro')}
      </div>
      {importNote ? <p className="mb-3 text-[12px] text-muted-foreground">{importNote}</p> : null}

      {grouped.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title={t('bench.empty')}
          body={t('bench.emptyBody')}
          action={<Button onClick={openNew}>{t('bench.add')}</Button>}
          secondary={
            <Button variant="outline" onClick={() => fileRef.current?.click()}>
              {t('bench.import')}
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="table-wrap">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-border bg-muted/40 text-[11.5px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{t('bench.col.product')}</th>
                  <th className="px-4 py-2.5 font-medium">{t('bench.col.bucket')}</th>
                  <th className="px-4 py-2.5 text-right font-medium">{t('bench.col.price')}</th>
                  <th className="px-4 py-2.5 font-medium">{t('bench.col.source')}</th>
                  <th className="px-4 py-2.5 font-medium">{t('bench.col.confidence')}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {grouped.map((benchmark) => (
                  <tr key={benchmark.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{benchmark.product}</div>
                      <div className="text-[11.5px] text-muted-foreground">{benchmark.tier || '—'}</div>
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{benchmark.company_size_bucket}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatMoney(benchmark.price_per_seat, benchmark.currency, locale)}
                      <span className="text-[11px] text-muted-foreground"> / {t('bench.perSeat')}</span>
                    </td>
                    <td className="max-w-[220px] px-4 py-2.5">
                      <span className="line-clamp-2 text-[12px] text-muted-foreground">{benchmark.source}</span>
                      <span className="text-[11px] text-muted-foreground/70">
                        {formatDate(benchmark.created_at.slice(0, 10), locale)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={benchmark.confidence === 'high' ? 'success' : benchmark.confidence === 'low' ? 'danger' : 'warning'}>
                        {t(`bench.confidence.${benchmark.confidence}`)}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(benchmark)} aria-label={t('detail.edit')}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-danger"
                          onClick={() => {
                            if (window.confirm(t('bench.deleteConfirm'))) void deleteBenchmark(benchmark.id);
                          }}
                          aria-label={t('settings.remove')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? t('bench.edit') : t('bench.add')}
        description={t('bench.modalHint')}
        wide
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('bench.col.product')}>
              <Input value={form.product} onChange={(event) => setForm({ ...form, product: event.target.value })} placeholder="Slack" />
            </Field>
            <Field label={t('bench.col.tier')}>
              <Input value={form.tier} onChange={(event) => setForm({ ...form, tier: event.target.value })} placeholder="Business+" />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t('bench.col.price')}>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={form.price_per_seat}
                onChange={(event) => setForm({ ...form, price_per_seat: Number(event.target.value) })}
              />
            </Field>
            <Field label={t('common.currency')}>
              <Select
                value={form.currency}
                onChange={(event) => setForm({ ...form, currency: event.target.value as Benchmark['currency'] })}
              >
                {['EUR', 'USD', 'CZK', 'GBP'].map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('bench.col.bucket')}>
              <Select
                value={form.company_size_bucket}
                onChange={(event) =>
                  setForm({ ...form, company_size_bucket: event.target.value as Benchmark['company_size_bucket'] })
                }
              >
                <option value="10-50">10-50</option>
                <option value="51-200">51-200</option>
                <option value="201-1000">201-1000</option>
              </Select>
            </Field>
          </div>
          <Field label={t('bench.col.source')} hint={t('bench.sourceHint')}>
            <Input
              value={form.source}
              onChange={(event) => setForm({ ...form, source: event.target.value })}
              placeholder="Vendor price list 2026, URL"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('bench.col.confidence')}>
              <Select
                value={form.confidence}
                onChange={(event) => setForm({ ...form, confidence: event.target.value as Benchmark['confidence'] })}
              >
                <option value="low">{t('bench.confidence.low')}</option>
                <option value="medium">{t('bench.confidence.medium')}</option>
                <option value="high">{t('bench.confidence.high')}</option>
              </Select>
            </Field>
            <Field label={t('bench.col.notes')}>
              <Input value={form.notes ?? ''} onChange={(event) => setForm({ ...form, notes: event.target.value || null })} />
            </Field>
          </div>
          {error ? <p className="text-[12px] text-danger">{error}</p> : null}
          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={() => void save()} disabled={busy}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {t('common.save')}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
