import type {
  Confidence,
  DraftMessage,
  ExtractField,
  ExtractedContract,
  Language,
  ReplyAnalysis,
  Strategy,
  TacticId,
  TacticRecommendation,
} from './types';
import { invokeEdge } from './supabase';

const TACTIC_IDS: TacticId[] = [
  'right_sizing_seats',
  'competitor_quote',
  'multi_year_commit',
  'price_increase_cap',
  'annual_prepayment',
  'end_of_quarter_timing',
  'remove_auto_renew',
];

export const TACTIC_TITLES: Record<TacticId, { sk: string; en: string }> = {
  right_sizing_seats: { sk: 'Zníženie počtu licencií', en: 'Right-size seats' },
  competitor_quote: { sk: 'Ponuka od konkurencie', en: 'Competitor quote' },
  multi_year_commit: { sk: 'Viacročný záväzok za zľavu', en: 'Multi-year commit for discount' },
  price_increase_cap: { sk: 'Limit navýšenia ceny', en: 'Price-increase cap' },
  annual_prepayment: { sk: 'Ročná platba vopred za zľavu', en: 'Annual prepayment for discount' },
  end_of_quarter_timing: { sk: 'Načasovanie na koniec kvartálu', en: 'End-of-quarter timing' },
  remove_auto_renew: { sk: 'Odstránenie automatickej obnovy', en: 'Remove auto-renew clause' },
};

/* ------------------------------------------------------------------ */
/* Validation — every AI payload is schema-checked before it is saved  */
/* ------------------------------------------------------------------ */

const CONFIDENCES: Confidence[] = ['low', 'medium', 'high'];

function field<T>(raw: unknown, check: (value: unknown) => value is T): ExtractField<T> {
  if (!raw || typeof raw !== 'object') return { value: null, confidence: 'low' };
  const source = raw as Record<string, unknown>;
  const value = check(source.value) ? (source.value as T) : null;
  const confidence = CONFIDENCES.includes(source.confidence as Confidence)
    ? (source.confidence as Confidence)
    : 'low';
  return {
    value: value == null ? null : value,
    confidence: value == null ? 'low' : confidence,
    note: typeof source.note === 'string' ? source.note : null,
  };
}

const isString = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isInt = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);
const isBool = (value: unknown): value is boolean => typeof value === 'boolean';
const isCurrency = (value: unknown): value is 'EUR' | 'USD' => value === 'EUR' || value === 'USD';
const isCycle = (value: unknown): value is 'monthly' | 'annual' => value === 'monthly' || value === 'annual';
const isIsoDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

export function validateExtraction(raw: unknown): ExtractedContract {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid extraction payload');
  const source = raw as Record<string, unknown>;
  const missing = Array.isArray(source.missing_fields)
    ? source.missing_fields.filter((item): item is string => typeof item === 'string')
    : [];
  return {
    vendor_name: field(source.vendor_name, isString),
    product: field(source.product, isString),
    price_amount: field(source.price_amount, isNumber),
    currency: field(source.currency, isCurrency),
    billing_cycle: field(source.billing_cycle, isCycle),
    seats_purchased: field(source.seats_purchased, isInt),
    start_date: field(source.start_date, isIsoDate),
    end_date: field(source.end_date, isIsoDate),
    notice_days: field(source.notice_days, isInt),
    auto_renew: field(source.auto_renew, isBool),
    price_increase_cap_percent: field(source.price_increase_cap_percent, isNumber),
    category: field(source.category, isString),
    missing_fields: missing,
  };
}

export function validateStrategy(raw: unknown): Strategy {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid strategy payload');
  const source = raw as Record<string, unknown>;
  const leverages: Strategy['leverage'][] = ['strong', 'medium', 'weak'];
  const tactics = Array.isArray(source.tactics)
    ? (source.tactics as unknown[])
        .map((item, index): TacticRecommendation | null => {
          if (!item || typeof item !== 'object') return null;
          const tactic = item as Record<string, unknown>;
          const id = TACTIC_IDS.includes(tactic.id as TacticId) ? (tactic.id as TacticId) : null;
          if (!id) return null;
          return {
            id,
            title: isString(tactic.title) ? tactic.title : id,
            reasoning: isString(tactic.reasoning) ? tactic.reasoning : '',
            priority: (tactic.priority === 2 ? 2 : tactic.priority === 3 ? 3 : 1) as 1 | 2 | 3,
          };
        })
        .filter((item): item is TacticRecommendation => item !== null)
        .slice(0, 3)
        .map((item, index) => ({ ...item, priority: (index + 1) as 1 | 2 | 3 }))
    : [];

  const numberOrNull = (value: unknown) => (isNumber(value) ? value : null);

  // Recompute the honest warning from the returned leverage so a weak case is never softened.
  const leverage = leverages.includes(source.leverage as Strategy['leverage'])
    ? (source.leverage as Strategy['leverage'])
    : 'weak';

  return {
    leverage,
    leverage_reason: isString(source.leverage_reason) ? source.leverage_reason : '',
    savings_range_low: numberOrNull(source.savings_range_low),
    savings_range_high: numberOrNull(source.savings_range_high),
    target_price: numberOrNull(source.target_price),
    walkaway_price: numberOrNull(source.walkaway_price),
    tactics,
    summary: isString(source.summary) ? source.summary : '',
    benchmark_note: isString(source.benchmark_note) ? source.benchmark_note : 'no benchmark data',
    recommended_action: isString(source.recommended_action) ? source.recommended_action : '',
    honest_warning: isString(source.honest_warning) ? source.honest_warning : null,
  };
}

export function validateDraft(raw: unknown, language: Language): DraftMessage {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid draft payload');
  const source = raw as Record<string, unknown>;
  if (!isString(source.body)) throw new Error('Draft body is empty');
  return {
    subject: isString(source.subject) ? source.subject : 'Renewal negotiation',
    body: source.body,
    language,
    tactics_used: Array.isArray(source.tactics_used)
      ? source.tactics_used.filter((item): item is TacticId => TACTIC_IDS.includes(item as TacticId))
      : [],
  };
}

export function validateReply(raw: unknown): ReplyAnalysis {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid reply payload');
  const source = raw as Record<string, unknown>;
  const stances: ReplyAnalysis['vendor_stance'][] = ['accepting', 'partial', 'resisting', 'unclear'];
  return {
    summary: isString(source.summary) ? source.summary : '',
    vendor_stance: stances.includes(source.vendor_stance as ReplyAnalysis['vendor_stance'])
      ? (source.vendor_stance as ReplyAnalysis['vendor_stance'])
      : 'unclear',
    counter_subject: isString(source.counter_subject) ? source.counter_subject : 'Re: renewal',
    counter_body: isString(source.counter_body) ? source.counter_body : '',
  };
}

/* ------------------------------------------------------------------ */
/* Public API — all calls run in Edge Functions; no key in the browser  */
/* ------------------------------------------------------------------ */

export interface AiResult<T> {
  data: T;
  /** Kept for UI compatibility. Always false: there is no local AI engine. */
  demo: false;
}

export interface ExtractionInput {
  text?: string;
  images?: { mime: string; base64: string }[];
}

export async function extractContract(input: ExtractionInput): Promise<AiResult<ExtractedContract>> {
  const raw = await invokeEdge<unknown>('extract-contract', input);
  return { data: validateExtraction(raw), demo: false };
}

export async function prepareStrategy(input: {
  contractId: string;
  language: Language;
}): Promise<AiResult<Strategy> & { benchmarkMissing: boolean; benchmarksUsed: number }> {
  const raw = await invokeEdge<Record<string, unknown>>('negotiation-strategy', {
    contract_id: input.contractId,
    language: input.language,
  });
  return {
    data: validateStrategy(raw),
    demo: false,
    benchmarkMissing: Boolean(raw.benchmark_missing),
    benchmarksUsed: Array.isArray(raw.benchmarks_used) ? raw.benchmarks_used.length : 0,
  };
}

export async function draftMessage(input: {
  contractId: string;
  language: Language;
  tactics: TacticId[];
  targetPrice: number | null;
  instruction?: string;
  senderName?: string;
}): Promise<AiResult<DraftMessage>> {
  const raw = await invokeEdge<unknown>('draft-negotiation-message', {
    contract_id: input.contractId,
    language: input.language,
    tactics: input.tactics,
    target_price: input.targetPrice,
    instruction: input.instruction ?? null,
    sender_name: input.senderName ?? null,
  });
  return { data: validateDraft(raw, input.language), demo: false };
}

export async function analyzeReply(input: {
  negotiationId: string;
  text: string;
  language: Language;
}): Promise<AiResult<ReplyAnalysis>> {
  const raw = await invokeEdge<unknown>('analyze-vendor-reply', {
    negotiation_id: input.negotiationId,
    reply_text: input.text,
    language: input.language,
  });
  return { data: validateReply(raw), demo: false };
}
