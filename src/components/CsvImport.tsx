import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileUp, Loader2, Upload } from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Select } from './ui/input';
import { useI18n } from '@/lib/i18n';
import { parseCsv } from '@/lib/csv';
import { useStore, type ContractInput } from '@/lib/store';
import { cn } from '@/lib/utils';

type FieldKey =
  | 'vendor_name'
  | 'product'
  | 'price_amount'
  | 'currency'
  | 'billing_cycle'
  | 'seats_purchased'
  | 'seats_used'
  | 'start_date'
  | 'end_date'
  | 'notice_days'
  | 'auto_renew'
  | 'price_increase_cap_percent'
  | 'notes';

const REQUIRED: FieldKey[] = ['vendor_name', 'product', 'price_amount', 'end_date'];
const FIELDS: FieldKey[] = [
  'vendor_name',
  'product',
  'price_amount',
  'currency',
  'billing_cycle',
  'seats_purchased',
  'seats_used',
  'start_date',
  'end_date',
  'notice_days',
  'auto_renew',
  'price_increase_cap_percent',
  'notes',
];

const ALIASES: Record<FieldKey, string[]> = {
  vendor_name: ['vendor', 'dodavatel', 'supplier', 'vendor name', 'dodávateľ'],
  product: ['product', 'plan', 'produkt', 'tier', 'service'],
  price_amount: ['price', 'amount', 'cena', 'suma', 'total', 'price_amount', 'annual price'],
  currency: ['currency', 'mena', 'ccy'],
  billing_cycle: ['cycle', 'billing', 'billing_cycle', 'period', 'obdobie'],
  seats_purchased: ['seats', 'licenses', 'licencie', 'pocet licencii', 'seats_purchased'],
  seats_used: ['used', 'seats_used', 'vyuzite', 'active seats'],
  start_date: ['start', 'start_date', 'zaciatok', 'od'],
  end_date: ['end', 'end_date', 'renewal', 'koniec', 'do', 'expiry'],
  notice_days: ['notice', 'notice_days', 'vypovedna lehota', 'notice period'],
  auto_renew: ['auto_renew', 'autorenew', 'auto renew'],
  price_increase_cap_percent: ['cap', 'price_cap', 'increase_cap', 'price_increase_cap_percent'],
  notes: ['notes', 'note', 'poznamka', 'comment'],
};

function guessColumn(header: string, field: FieldKey): boolean {
  const clean = header.trim().toLowerCase();
  return ALIASES[field].some((alias) => clean === alias || clean.includes(alias));
}

function parseDate(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const dotted = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (dotted) {
    const [, day, month, year] = dotted;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  const parsed = Date.parse(text);
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  return null;
}

function parseNumber(value: string): number | null {
  const clean = value.replace(/\s/g, '').replace(',', '.').replace(/[^\d.\-]/g, '');
  if (!clean) return null;
  const parsed = Number(clean);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseBool(value: string): boolean {
  return /^(true|yes|1|áno|ano|y)$/i.test(value.trim());
}

interface PreparedRow {
  line: number;
  input: ContractInput | null;
  error: string | null;
}

export function CsvImport() {
  const { t } = useI18n();
  const { addContract } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Partial<Record<FieldKey, number>>>({});
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState(0);
  const [done, setDone] = useState(false);
  const [fileError, setFileError] = useState('');

  const readFile = async (file: File) => {
    setFileError('');
    setDone(false);
    setImported(0);
    try {
      const parsed = parseCsv(await file.text());
      if (parsed.length < 2) throw new Error('empty');
      const headerRow = parsed[0].map((header) => header.trim());
      const nextMapping: Partial<Record<FieldKey, number>> = {};
      FIELDS.forEach((field) => {
        const index = headerRow.findIndex((header) => guessColumn(header, field));
        if (index >= 0) nextMapping[field] = index;
      });
      setHeaders(headerRow);
      setRows(parsed.slice(1));
      setMapping(nextMapping);
      setFileName(file.name);
    } catch {
      setFileError(t('csv.unreadable'));
    }
  };

  const prepared = useMemo<PreparedRow[]>(() => {
    if (!headers.length) return [];
    return rows.map((row, index) => {
      const get = (field: FieldKey) => {
        const column = mapping[field];
        return column === undefined ? '' : (row[column] ?? '').trim();
      };

      const vendor = get('vendor_name');
      const product = get('product');
      const price = parseNumber(get('price_amount'));
      const end = parseDate(get('end_date'));

      const missing = REQUIRED.filter((field) => {
        if (field === 'price_amount') return price === null;
        if (field === 'end_date') return end === null;
        return get(field).length === 0;
      });
      if (missing.length) {
        return { line: index + 2, input: null, error: `${t('csv.missing')}: ${missing.join(', ')}` };
      }

      const currencyRaw = get('currency').toUpperCase();
      const currency = currencyRaw === 'USD' || currencyRaw === 'CZK' || currencyRaw === 'GBP' ? currencyRaw : 'EUR';
      const cycleRaw = get('billing_cycle').toLowerCase();
      const cycle = cycleRaw.startsWith('m') || cycleRaw.includes('mes') ? 'monthly' : 'annual';
      const seats = parseNumber(get('seats_purchased'));
      const seatsUsed = parseNumber(get('seats_used'));
      const notice = parseNumber(get('notice_days'));
      const cap = parseNumber(get('price_increase_cap_percent'));
      const start = parseDate(get('start_date'));

      return {
        line: index + 2,
        error: null,
        input: {
          vendor_name: vendor,
          vendor_website: null,
          category: null,
          product,
          price_amount: price as number,
          currency,
          billing_cycle: cycle,
          seats_purchased: seats === null ? 0 : Math.round(seats),
          seats_used: seatsUsed === null ? null : Math.round(seatsUsed),
          start_date: start ?? end!,
          end_date: end!,
          notice_days: notice === null ? 30 : Math.round(notice),
          auto_renew: parseBool(get('auto_renew')),
          price_increase_cap_percent: cap,
          notes: get('notes') || null,
          status: 'active',
          source: 'csv',
        },
      };
    });
  }, [headers.length, mapping, rows, t]);

  const valid = prepared.filter((row) => row.input);
  const invalid = prepared.filter((row) => !row.input);
  const missingRequired = REQUIRED.filter((field) => mapping[field] === undefined);

  const importRows = async () => {
    setImporting(true);
    let count = 0;
    for (const row of valid) {
      if (!row.input) continue;
      try {
        await addContract(row.input);
        count += 1;
        setImported(count);
      } catch {
        // continue with the next row; the summary shows what passed
      }
    }
    setImporting(false);
    setDone(true);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-[13.5px]">{t('csv.title')}</CardTitle>
          <p className="text-[12px] text-muted-foreground">{t('csv.subtitle')}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const file = event.dataTransfer.files?.[0];
              if (file) void readFile(file);
            }}
            className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 px-4 py-8 text-center transition-colors hover:border-primary/40 hover:bg-accent/30"
          >
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-card text-primary">
              <Upload className="h-4 w-4" />
            </span>
            <span className="text-[13px] font-medium">{t('csv.drop')}</span>
            {fileName ? <span className="text-[12px] text-muted-foreground">{fileName}</span> : null}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void readFile(file);
            }}
          />
          <p className="text-[11.5px] text-muted-foreground">{t('csv.requiredNote')}</p>
          {fileError ? <p className="text-[12px] text-danger">{fileError}</p> : null}
        </CardContent>
      </Card>

      {headers.length ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-[13.5px]">{t('csv.mapping')}</CardTitle>
            <p className="text-[12px] text-muted-foreground">{t('csv.mappingHint')}</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {FIELDS.map((field) => (
                <label key={field} className="flex items-center gap-2 text-[12px]">
                  <span className="w-40 shrink-0 text-muted-foreground">
                    {t(`csv.field.${field}` as 'csv.field.vendor_name')}
                    {REQUIRED.includes(field) ? <span className="text-danger"> *</span> : null}
                  </span>
                  <Select
                    value={mapping[field] ?? ''}
                    onChange={(event) =>
                      setMapping((current) => ({
                        ...current,
                        [field]: event.target.value === '' ? undefined : Number(event.target.value),
                      }))
                    }
                    className="min-w-0 flex-1"
                  >
                    <option value="">—</option>
                    {headers.map((header, index) => (
                      <option key={`${header}-${index}`} value={index}>
                        {header}
                      </option>
                    ))}
                  </Select>
                </label>
              ))}
            </div>

            {missingRequired.length ? (
              <p className="rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-[12px] text-warning">
                {t('csv.mapRequired')}: {missingRequired.join(', ')}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {prepared.length ? (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-[13.5px]">{t('csv.report')}</CardTitle>
              <div className="flex items-center gap-2">
                <Badge tone="success">
                  {valid.length} {t('csv.valid')}
                </Badge>
                <Badge tone={invalid.length ? 'danger' : 'neutral'}>
                  {invalid.length} {t('csv.invalid')}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {invalid.length ? (
              <ul className="max-h-56 space-y-1 overflow-y-auto text-[12px] scroll-area">
                {invalid.map((row) => (
                  <li key={row.line} className="flex items-start gap-2 text-danger">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      {t('csv.line')} {row.line}: {row.error}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flex items-center gap-1.5 text-[12.5px] text-success">
                <CheckCircle2 className="h-4 w-4" />
                {t('csv.allValid')}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <span className={cn('text-[12px] text-muted-foreground', done && 'text-success')}>
                {done
                  ? `${t('csv.imported')}: ${imported} / ${valid.length}`
                  : `${t('csv.ready')}: ${valid.length}`}
              </span>
              <Button
                onClick={() => void importRows()}
                disabled={importing || valid.length === 0 || done || missingRequired.length > 0}
              >
                {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />}
                {importing ? `${t('csv.importing')} ${imported}/${valid.length}` : t('csv.import')}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
