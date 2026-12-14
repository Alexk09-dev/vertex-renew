import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  PencilLine,
  Sparkles,
  Upload,
} from 'lucide-react';
import { PageHeader } from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { extractContract } from '@/lib/ai';
import { useI18n } from '@/lib/i18n';
import { useRouter } from '@/lib/router';
import { ApiError } from '@/lib/supabase';
import { useStore, type ContractInput } from '@/lib/store';
import type { Confidence, ExtractedContract } from '@/lib/types';
import { cn, formatMoney, toISODate, today } from '@/lib/utils';
import { CsvImport } from '@/components/CsvImport';

type Step = 'input' | 'review' | 'saved';
type Mode = 'document' | 'csv';

const TONE: Record<Confidence, 'success' | 'warning' | 'danger'> = {
  high: 'success',
  medium: 'warning',
  low: 'danger',
};

async function renderPdfToImages(file: File, maxPages = 2): Promise<{ mime: string; base64: string }[]> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const images: { mime: string; base64: string }[] = [];
  for (let index = 1; index <= Math.min(doc.numPages, maxPages); index += 1) {
    const page = await doc.getPage(index);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const context = canvas.getContext('2d');
    if (!context) continue;
    await page.render({ canvasContext: context, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/png');
    images.push({ mime: 'image/png', base64: dataUrl.split(',')[1] ?? '' });
  }
  return images;
}

async function readPdfText(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];
  for (let index = 1; index <= Math.min(doc.numPages, 12); index += 1) {
    const page = await doc.getPage(index);
    const content = await page.getTextContent();
    pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
  }
  return pages.join('\n\n').trim();
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('read_failed'));
    reader.readAsDataURL(file);
  });
}

export function ImportPage() {
  const { t, locale } = useI18n();
  const { navigate } = useRouter();
  const { addContract, uploadDocument, documentUrl } = useStore();

  const [mode, setMode] = useState<Mode>('document');
  const [step, setStep] = useState<Step>('input');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ExtractedContract | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [documentPath, setDocumentPath] = useState<string | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [vendor, setVendor] = useState('');
  const [product, setProduct] = useState('');
  const [price, setPrice] = useState<number | ''>('');
  const [currency, setCurrency] = useState<ContractInput['currency']>('EUR');
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('annual');
  const [seats, setSeats] = useState<number | ''>('');
  const [seatsUsed, setSeatsUsed] = useState<number | ''>('');
  const [startDate, setStartDate] = useState(toISODate(today()));
  const [endDate, setEndDate] = useState('');
  const [noticeDays, setNoticeDays] = useState<number | ''>('');
  const [autoRenew, setAutoRenew] = useState<boolean | null>(null);
  const [cap, setCap] = useState<number | ''>('');
  const [reviewError, setReviewError] = useState('');
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setStep('input');
    setText('');
    setResult(null);
    setSavedId(null);
    setFileName('');
    setDocumentPath(null);
    setSourceUrl(null);
    setReviewError('');
    setError('');
    setVendor('');
    setProduct('');
    setPrice('');
    setEndDate('');
    setNoticeDays('');
    setSeats('');
    setSeatsUsed('');
    setCap('');
    setAutoRenew(null);
  };

  const showManual = (message: string) => {
    setError(message);
    setResult(null);
    setStep('review');
  };

  const handleFile = async (file: File) => {
    setBusy(true);
    setError('');
    setFileName(file.name);
    try {
      const uploaded = await uploadDocument(file);
      setDocumentPath(uploaded.path);
      try {
        setSourceUrl(await documentUrl(uploaded.path));
      } catch {
        setSourceUrl(null);
      }

      const lower = file.name.toLowerCase();
      if (lower.endsWith('.pdf')) {
        const extracted = await readPdfText(file);
        if (extracted.length >= 30) {
          setText(extracted);
          return;
        }
        // No text layer: send rendered pages to the model (OCR fallback).
        const images = await renderPdfToImages(file);
        if (images.length === 0) throw new Error('unreadable');
        await runExtraction({ images });
        return;
      }
      if (file.type === 'message/rfc822' || lower.endsWith('.eml') || lower.endsWith('.txt')) {
        const raw = await file.text();
        setText(raw);
        return;
      }
      if (file.type.startsWith('image/')) {
        const base64 = await readFileAsBase64(file);
        await runExtraction({ images: [{ mime: file.type, base64 }] });
        return;
      }
      throw new Error('unsupported');
    } catch (fileError) {
      const code = fileError instanceof Error ? fileError.message : 'unreadable';
      setError(code === 'unsupported' ? t('import.unsupported') : t('import.unreadable'));
    } finally {
      setBusy(false);
    }
  };

  const runExtraction = async (input?: { images?: { mime: string; base64: string }[] }) => {
    const payload = input ?? { text };
    if (!input && text.trim().length < 30) {
      setError(t('import.tooShort'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const extraction = await extractContract(payload);
      const data = extraction.data;
      setResult(data);
      setVendor(data.vendor_name.value ?? '');
      setProduct(data.product.value ?? '');
      setPrice(data.price_amount.value ?? '');
      setCurrency(data.currency.value ?? 'EUR');
      setCycle(data.billing_cycle.value ?? 'annual');
      setSeats(data.seats_purchased.value ?? '');
      setSeatsUsed('');
      setStartDate(data.start_date.value ?? toISODate(today()));
      setEndDate(data.end_date.value ?? '');
      setNoticeDays(data.notice_days.value ?? '');
      setAutoRenew(data.auto_renew.value);
      setCap(data.price_increase_cap_percent.value ?? '');
      setStep('review');
    } catch (extractionError) {
      if (extractionError instanceof ApiError && extractionError.code === 'llm_daily_limit_reached') {
        showManual(t('import.quota'));
      } else if (extractionError instanceof ApiError && extractionError.code === 'llm_timeout') {
        showManual(t('import.timeout'));
      } else if (extractionError instanceof ApiError && extractionError.code === 'llm_invalid_json') {
        showManual(t('import.invalidJson'));
      } else {
        showManual(t('import.failedManual'));
      }
    } finally {
      setBusy(false);
    }
  };

  const conf = (key: keyof ExtractedContract): Confidence => {
    const value = result?.[key];
    if (!value || typeof value !== 'object' || !('confidence' in value)) return 'low';
    return (value as { confidence: Confidence }).confidence;
  };

  const badge = (key: keyof ExtractedContract) =>
    result ? (
      <Badge tone={TONE[conf(key)]}>
        {t(
          conf(key) === 'high'
            ? 'import.highConfidence'
            : conf(key) === 'medium'
              ? 'import.midConfidence'
              : 'import.lowConfidence'
        )}
      </Badge>
    ) : null;

  const lowRing = (key: keyof ExtractedContract) =>
    result && conf(key) === 'low' ? 'rounded-lg bg-danger/15 p-0.5' : 'p-0.5';

  const save = async () => {
    if (!vendor.trim() || !product.trim() || !price || !endDate) {
      setReviewError(t('import.required'));
      return;
    }
    setSaving(true);
    setReviewError('');
    const input: ContractInput = {
      vendor_name: vendor,
      vendor_website: null,
      category: result?.category.value ?? null,
      product,
      price_amount: Number(price),
      currency,
      billing_cycle: cycle,
      seats_purchased: Number(seats) || 0,
      seats_used: seatsUsed === '' ? null : Number(seatsUsed),
      start_date: startDate || toISODate(today()),
      end_date: endDate,
      notice_days: Number(noticeDays) || 30,
      auto_renew: autoRenew ?? true,
      price_increase_cap_percent: cap === '' ? null : Number(cap),
      notes: text.slice(0, 2000) || null,
      status: 'active',
      source: fileName ? (fileName.toLowerCase().endsWith('.eml') ? 'email' : 'invoice') : 'manual',
      document_path: documentPath,
      document_name: fileName || null,
    };
    try {
      const contract = await addContract(input);
      setSavedId(contract.id);
      setStep('saved');
    } catch (saveError) {
      setReviewError(saveError instanceof Error ? saveError.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title={t('import.title')} subtitle={t('import.subtitle')} />

      <div className="mb-5 flex gap-1 rounded-lg border border-border bg-card p-0.5 text-[12.5px]">
        {(['document', 'csv'] as Mode[]).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setMode(item)}
            className={cn(
              'flex-1 rounded-md px-3 py-1.5 font-medium transition-colors',
              mode === item ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t(item === 'document' ? 'import.tabDocument' : 'import.tabCsv')}
          </button>
        ))}
      </div>

      {mode === 'csv' ? (
        <CsvImport />
      ) : (
        <>
          <div className="mb-5 flex items-center gap-2 text-[12px]">
            {(['input', 'review', 'saved'] as Step[]).map((item, index) => (
              <span key={item} className="flex items-center gap-2">
                {index > 0 ? <span className="h-px w-6 bg-border" /> : null}
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium',
                    step === item ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'
                  )}
                >
                  <span
                    className={cn(
                      'grid h-4 w-4 place-items-center rounded-full text-[10px]',
                      step === item ? 'bg-primary text-primary-foreground' : 'bg-muted'
                    )}
                  >
                    {index + 1}
                  </span>
                  {t(`import.step${index + 1}` as 'import.step1')}
                </span>
              </span>
            ))}
          </div>

          {step === 'input' ? (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-[13.5px]">{t('import.paste')}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Textarea
                    rows={14}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    placeholder={t('import.placeholder')}
                    className="min-h-[240px]"
                  />
                  {error ? (
                    <p className="rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-[12.5px] text-danger">
                      {error}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11.5px] text-muted-foreground">{text.trim().length} / 30+</span>
                    <Button onClick={() => void runExtraction()} disabled={busy}>
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      {busy ? t('import.extracting') : t('import.extract')}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-[13.5px]">{t('import.upload')}</CardTitle>
                  <p className="text-[12px] text-muted-foreground">{t('import.fileHint')}</p>
                </CardHeader>
                <CardContent>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      const file = event.dataTransfer.files?.[0];
                      if (file) void handleFile(file);
                    }}
                    className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 px-4 py-10 text-center transition-colors hover:border-primary/40 hover:bg-accent/30"
                  >
                    <span className="grid h-10 w-10 place-items-center rounded-lg bg-card text-primary">
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    </span>
                    <span className="text-[13px] font-medium">{t('import.dropHint')}</span>
                    {fileName ? (
                      <span className="inline-flex max-w-full items-center gap-1.5 truncate text-[12px] text-muted-foreground">
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        {fileName}
                      </span>
                    ) : null}
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp,message/rfc822,.eml,.txt"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void handleFile(file);
                    }}
                  />
                  <Button
                    variant="outline"
                    className="mt-3 w-full"
                    onClick={() => {
                      setResult(null);
                      setStep('review');
                    }}
                  >
                    <PencilLine className="h-3.5 w-3.5" />
                    {t('import.manual')}
                  </Button>
                </CardContent>
              </Card>
            </div>
          ) : null}

          {step === 'review' ? (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-[13.5px]">{t('import.review')}</CardTitle>
                    {result ? <Badge tone="primary">{t('import.aiExtracted')}</Badge> : <Badge tone="warning">{t('import.manualBadge')}</Badge>}
                  </div>
                  <p className="text-[12px] text-muted-foreground">
                    {result ? t('import.reviewHint') : t('import.manualHint')}
                  </p>
                </CardHeader>
                <CardContent className="space-y-3">
                  {error ? (
                    <p className="rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-[12.5px] text-warning">
                      {error}
                    </p>
                  ) : null}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className={lowRing('vendor_name')}>
                      <Field label={t('contracts.filter.vendor')} hint={badge('vendor_name')}>
                        <Input value={vendor} onChange={(event) => setVendor(event.target.value)} placeholder="Slack" />
                      </Field>
                    </div>
                    <div className={lowRing('product')}>
                      <Field label={t('detail.pricing')} hint={badge('product')}>
                        <Input value={product} onChange={(event) => setProduct(event.target.value)} placeholder="Business+" />
                      </Field>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className={lowRing('price_amount')}>
                      <Field label={t('detail.annualValue')} hint={badge('price_amount')}>
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          value={price}
                          onChange={(event) => setPrice(event.target.value === '' ? '' : Number(event.target.value))}
                        />
                      </Field>
                    </div>
                    <div className={lowRing('currency')}>
                      <Field label={t('common.currency')} hint={badge('currency')}>
                        <Select
                          value={currency}
                          onChange={(event) => setCurrency(event.target.value as ContractInput['currency'])}
                        >
                          {['EUR', 'USD', 'CZK', 'GBP'].map((code) => (
                            <option key={code} value={code}>
                              {code}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>
                    <div className={lowRing('billing_cycle')}>
                      <Field label={t('contracts.col.annual')} hint={badge('billing_cycle')}>
                        <Select value={cycle} onChange={(event) => setCycle(event.target.value as 'monthly' | 'annual')}>
                          <option value="annual">{t('cycle.annual')}</option>
                          <option value="monthly">{t('cycle.monthly')}</option>
                        </Select>
                      </Field>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className={lowRing('seats_purchased')}>
                      <Field label={t('detail.seatsPurchased')} hint={badge('seats_purchased')}>
                        <Input
                          type="number"
                          min={0}
                          value={seats}
                          onChange={(event) => setSeats(event.target.value === '' ? '' : Number(event.target.value))}
                        />
                      </Field>
                    </div>
                    <Field label={t('detail.seatsUsed')} hint={t('detail.seatsUnknown')}>
                      <Input
                        type="number"
                        min={0}
                        value={seatsUsed}
                        onChange={(event) => setSeatsUsed(event.target.value === '' ? '' : Number(event.target.value))}
                      />
                    </Field>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className={lowRing('start_date')}>
                      <Field label={t('detail.startDate')} hint={badge('start_date')}>
                        <Input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
                      </Field>
                    </div>
                    <div className={lowRing('end_date')}>
                      <Field label={t('detail.endDate')} hint={badge('end_date')}>
                        <Input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
                      </Field>
                    </div>
                    <div className={lowRing('notice_days')}>
                      <Field label={t('detail.noticeDays')} hint={badge('notice_days')}>
                        <Input
                          type="number"
                          min={0}
                          value={noticeDays}
                          onChange={(event) => setNoticeDays(event.target.value === '' ? '' : Number(event.target.value))}
                        />
                      </Field>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className={lowRing('auto_renew')}>
                      <Field label={t('detail.autoRenew')} hint={badge('auto_renew')}>
                        <Select
                          value={autoRenew === null ? 'unknown' : autoRenew ? 'yes' : 'no'}
                          onChange={(event) =>
                            setAutoRenew(event.target.value === 'unknown' ? null : event.target.value === 'yes')
                          }
                        >
                          <option value="unknown">{t('common.unknown')}</option>
                          <option value="yes">{t('detail.yes')}</option>
                          <option value="no">{t('detail.no')}</option>
                        </Select>
                      </Field>
                    </div>
                    <div className={lowRing('price_increase_cap_percent')}>
                      <Field label={t('detail.priceCap')} hint={badge('price_increase_cap_percent')}>
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="—"
                          value={cap}
                          onChange={(event) => setCap(event.target.value === '' ? '' : Number(event.target.value))}
                        />
                      </Field>
                    </div>
                  </div>

                  {reviewError ? (
                    <p className="rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-[12.5px] text-danger">
                      {reviewError}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-3">
                    <Button variant="outline" onClick={reset}>
                      <ArrowLeft className="h-3.5 w-3.5" />
                      {t('common.cancel')}
                    </Button>
                    <Button onClick={() => void save()} disabled={saving}>
                      {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                      {t('import.save')}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <div className="space-y-4">
                {result ? (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center gap-2 text-[13.5px]">
                        {result.missing_fields.length ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-warning" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                        )}
                        {t('import.missing')}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                      {result.missing_fields.length === 0 ? (
                        <p className="text-[12.5px] text-success">{t('import.missingNone')}</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {result.missing_fields.map((field) => (
                            <Badge key={field} tone="warning">
                              {field}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ) : null}

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-[13.5px]">{t('import.source')}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 pt-0">
                    {sourceUrl && documentPath ? (
                      <a
                        href={sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-primary hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {fileName || t('import.openSource')}
                      </a>
                    ) : fileName ? (
                      <p className="text-[12.5px] text-muted-foreground">{fileName}</p>
                    ) : (
                      <p className="text-[12.5px] text-muted-foreground">{t('import.noSource')}</p>
                    )}
                  </CardContent>
                </Card>

                {text ? (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-[13.5px]">{t('import.rawText')}</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-md bg-muted/40 px-3 py-2 font-sans text-[11.5px] leading-relaxed text-muted-foreground scroll-area">
                        {text}
                      </pre>
                    </CardContent>
                  </Card>
                ) : null}
              </div>
            </div>
          ) : null}

          {step === 'saved' ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-success/10 text-success">
                  <CheckCircle2 className="h-6 w-6" />
                </span>
                <p className="text-[15px] font-semibold">{t('import.saved')}</p>
                <p className="text-[13px] text-muted-foreground">
                  {vendor} · {product}
                  {price ? ` · ${formatMoney(Number(price), currency, locale)}` : ''}
                </p>
                <div className="mt-1 flex flex-wrap justify-center gap-2">
                  <Button onClick={() => savedId && navigate(`/contracts/${savedId}`)}>{t('import.viewContract')}</Button>
                  <Button variant="outline" onClick={reset}>
                    {t('import.another')}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
    </>
  );
}
