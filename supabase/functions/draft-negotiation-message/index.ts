// POST { contract_id, language, tactics, target_price, instruction }
// -> one email draft. The draft is never sent by the server.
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
  required: ['subject', 'body', 'tactics_used'],
  properties: {
    subject: { type: 'string' },
    body: { type: 'string' },
    tactics_used: { type: 'array', items: { type: 'string' } },
  },
};

const LANGUAGE_NAME: Record<string, string> = { sk: 'Slovak', en: 'English', cz: 'Czech' };

const SYSTEM = `You write one B2B renewal negotiation email from a customer to a software vendor.

Rules:
- Professional, concise, 120-180 words. No threats, no invented facts, no invented benchmark prices.
- Use only the tactics and numbers you are given. Never claim a market price unless a benchmark row is provided.
- State the requested price and the concrete ask (seat count, term, cap) clearly.
- One clear call to action with a deadline.
- Plain text body, paragraphs separated by blank lines, ending with the sender name placeholder.
- The email is a draft for a human to approve. It is never sent automatically.`;

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  try {
    const caller = await requireCaller(req);
    await checkQuota(caller);
    const body = await req.json();
    const contractId = body?.contract_id;
    if (!contractId) throw new HttpError(400, 'contract_required');
    const language = ['sk', 'en', 'cz'].includes(body?.language) ? body.language : 'sk';

    const { data: contract, error } = await caller.db
      .from('contracts')
      .select('*, vendors(name)')
      .eq('id', contractId)
      .single();
    if (error || !contract) throw new HttpError(404, 'contract_not_found');

    const vendorName = contract.vendors?.name ?? 'vendor';
    const { data: benchmarks } = await caller.db
      .from('benchmarks')
      .select('*')
      .ilike('product', vendorName)
      .limit(3);

    const user = `Write the email in ${LANGUAGE_NAME[language]}.

Contract: ${JSON.stringify({
      product: contract.product,
      price_amount: contract.price_amount,
      currency: contract.currency,
      billing_cycle: contract.billing_cycle,
      seats_purchased: contract.seats_purchased,
      seats_used: contract.seats_used,
      end_date: contract.end_date,
      notice_days: contract.notice_days,
      auto_renew: contract.auto_renew,
      price_increase_cap_percent: contract.price_increase_cap_percent,
    })}
Vendor: ${vendorName}
Tactics: ${JSON.stringify(body?.tactics ?? [])}
Target price: ${body?.target_price ?? 'not set'}
Benchmark rows (may be empty): ${JSON.stringify(benchmarks ?? [])}
Extra instruction from the user (may be null): ${body?.instruction ?? 'null'}
Sender name: ${body?.sender_name ?? ''}`;

    try {
      const llm = await callLlm(SYSTEM, user, 'negotiation_email', schema, { temperature: 0.3, timeoutMs: 90_000 });
      await logUsage(caller, 'draft-negotiation-message', llm.model, llm.usage, true);
      const result = assertShape(llm.data, ['subject', 'body']);
      await audit(caller, 'draft.generated', { contract_id: contractId, language });
      return json({ ...result, language });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'draft_failed';
      await logUsage(caller, 'draft-negotiation-message', Deno.env.get('LLM_MODEL') ?? 'unknown', null, false, message);
      throw error;
    }
  } catch (error) {
    return errorResponse(error);
  }
});
