// POST { text?: string, images?: [{ mime, base64 }], filename? }
// -> contract fields with per-field confidence. Never invents a value.
import {
  assertShape,
  callLlm,
  checkQuota,
  errorResponse,
  json,
  logUsage,
  preflight,
  requireCaller,
} from '../_shared/mod.ts';

const field = (type: string) => ({
  type: 'object',
  additionalProperties: false,
  required: ['value', 'confidence'],
  properties: {
    value: { type: [type, 'null'] },
    confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
    note: { type: ['string', 'null'] },
  },
});

const schema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'vendor_name',
    'product',
    'price_amount',
    'currency',
    'billing_cycle',
    'seats_purchased',
    'start_date',
    'end_date',
    'notice_days',
    'auto_renew',
    'price_increase_cap_percent',
    'category',
    'missing_fields',
  ],
  properties: {
    vendor_name: field('string'),
    product: field('string'),
    price_amount: field('number'),
    currency: field('string'),
    billing_cycle: field('string'),
    seats_purchased: field('integer'),
    start_date: field('string'),
    end_date: field('string'),
    notice_days: field('integer'),
    auto_renew: field('boolean'),
    price_increase_cap_percent: field('number'),
    category: field('string'),
    missing_fields: { type: 'array', items: { type: 'string' } },
  },
};

const SYSTEM = `You extract contract data from an invoice, order form or renewal email for a B2B software renewal tool.

Hard rules:
- Never invent data. If a value is not clearly present, return value null, confidence "low" and add the field name to missing_fields.
- currency must be one of "EUR", "USD", "CZK", "GBP"; null if the document does not show it.
- billing_cycle must be "monthly" or "annual"; infer only when the billing period is written.
- Dates must be ISO "YYYY-MM-DD". Use the subscription/contract dates, not the invoice due date.
- notice_days is the written notice period in days, only when stated or clearly derivable.
- auto_renew is true only when an automatic renewal clause is present, false only when the document says it does not renew.
- price_increase_cap_percent only when a cap is stated.
- price_amount is the total amount for one billing cycle, not per seat.
- confidence is "high" only when the value is written explicitly, "medium" when it comes from a clear calculation, "low" when uncertain.
- note may explain a calculation; otherwise null.`;

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  let caller: Awaited<ReturnType<typeof requireCaller>> | null = null;
  try {
    caller = await requireCaller(req);
    const { used, limit } = await checkQuota(caller);
    void used;

    const body = await req.json();
    const text = typeof body?.text === 'string' ? body.text.slice(0, 40_000) : '';
    const images = Array.isArray(body?.images)
      ? body.images
          .filter((image: unknown): image is { mime: string; base64: string } =>
            Boolean(image) &&
            typeof (image as { mime?: unknown }).mime === 'string' &&
            typeof (image as { base64?: unknown }).base64 === 'string')
          .slice(0, 3)
      : [];

    if (text.trim().length < 20 && images.length === 0) {
      return json({ error: 'text_too_short' }, 400);
    }

    const user = images.length
      ? `Extract the contract fields from the attached document image(s).${text ? `\n\nAlso use this extracted text:\n"""\n${text}\n"""` : ''}`
      : `Document text:\n"""\n${text}\n"""`;

    let result: Record<string, unknown>;
    try {
      const llm = await callLlm(SYSTEM, user, 'contract_extraction', schema, {
        images,
        temperature: 0,
        timeoutMs: 90_000,
      });
      await logUsage(caller, 'extract-contract', llm.model, llm.usage, true);
      result = assertShape(llm.data, ['vendor_name', 'product', 'price_amount', 'end_date', 'missing_fields']);
      return json({ ...result, quota: { used: used + 1, limit } });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'extraction_failed';
      await logUsage(caller, 'extract-contract', Deno.env.get('LLM_MODEL') ?? 'unknown', null, false, message);
      throw error;
    }
  } catch (error) {
    return errorResponse(error);
  }
});
