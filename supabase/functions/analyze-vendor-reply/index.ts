// POST { negotiation_id, reply_text, language } -> summary + counter draft.
import {
  assertShape,
  audit,
  callLlm,
  checkQuota,
  errorResponse,
  HttpError,
  json,
  logUsage,
  preflight,
  requireCaller,
} from '../_shared/mod.ts';

const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'vendor_stance', 'counter_subject', 'counter_body'],
  properties: {
    summary: { type: 'string' },
    vendor_stance: { type: 'string', enum: ['accepting', 'partial', 'resisting', 'unclear'] },
    counter_subject: { type: 'string' },
    counter_body: { type: 'string' },
  },
};

const LANGUAGE_NAME: Record<string, string> = { sk: 'Slovak', en: 'English', cz: 'Czech' };

const SYSTEM = `You read a software vendor's reply to a renewal negotiation and prepare the next step for the customer.

Rules:
- Summarize what the vendor actually offered in 2-3 sentences. Do not add facts that are not in the reply.
- Classify the stance: accepting, partial, resisting or unclear.
- Draft a short counter-response (max 120 words) that answers the concrete objection and repeats the ask. Never invent a discount the vendor did not offer.
- The counter-response is a draft only. A human approves and sends it.`;

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  try {
    const caller = await requireCaller(req);
    await checkQuota(caller);
    const body = await req.json();
    const reply = typeof body?.reply_text === 'string' ? body.reply_text.slice(0, 20_000) : '';
    if (reply.trim().length < 10) throw new HttpError(400, 'reply_too_short');
    const language = ['sk', 'en', 'cz'].includes(body?.language) ? body.language : 'sk';

    let negotiation = null;
    if (body?.negotiation_id) {
      const { data } = await caller.db
        .from('negotiations')
        .select('*, contracts(product, currency, vendors(name))')
        .eq('id', body.negotiation_id)
        .single();
      negotiation = data;
    }

    const user = `Vendor: ${negotiation?.contracts?.vendors?.name ?? body?.vendor_name ?? 'unknown'}
Product: ${negotiation?.contracts?.product ?? 'unknown'}
Our target price: ${negotiation?.target_price ?? 'not set'}
Write the summary and counter-response in ${LANGUAGE_NAME[language]}.

Vendor reply:
"""
${reply}
"""`;

    try {
      const llm = await callLlm(SYSTEM, user, 'vendor_reply_analysis', schema, { temperature: 0.3, timeoutMs: 90_000 });
      await logUsage(caller, 'analyze-vendor-reply', llm.model, llm.usage, true);
      const result = assertShape(llm.data, ['summary', 'vendor_stance', 'counter_body']);
      await audit(caller, 'reply.analyzed', {
        negotiation_id: body?.negotiation_id ?? null,
        stance: result.vendor_stance,
      });
      return json({ ...result, language });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'analysis_failed';
      await logUsage(caller, 'analyze-vendor-reply', Deno.env.get('LLM_MODEL') ?? 'unknown', null, false, message);
      throw error;
    }
  } catch (error) {
    return errorResponse(error);
  }
});
