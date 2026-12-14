// POST { contract_id }
// Loads the contract, benchmarks and alternatives from the database with the
// caller's RLS token, then asks the LLM for a strategy. Nothing is invented:
// benchmark rows are passed as data and returned in benchmark_ids.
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

const TACTICS = [
  'right_sizing_seats',
  'competitor_quote',
  'multi_year_commit',
  'price_increase_cap',
  'annual_prepayment',
  'end_of_quarter_timing',
  'remove_auto_renew',
] as const;

const schema = {
  type: 'object',
  additionalProperties: false,
  required: [
    'leverage', 'leverage_reason', 'savings_range_low', 'savings_range_high',
    'target_price', 'walkaway_price', 'tactics', 'summary', 'benchmark_note',
    'recommended_action', 'honest_warning',
  ],
  properties: {
    leverage: { type: 'string', enum: ['strong', 'medium', 'weak'] },
    leverage_reason: { type: 'string' },
    savings_range_low: { type: ['number', 'null'] },
    savings_range_high: { type: ['number', 'null'] },
    target_price: { type: ['number', 'null'] },
    walkaway_price: { type: ['number', 'null'] },
    tactics: {
      type: 'array',
      maxItems: 3,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'title', 'reasoning', 'priority'],
        properties: {
          id: { type: 'string', enum: [...TACTICS] },
          title: { type: 'string' },
          reasoning: { type: 'string' },
          priority: { type: 'integer', enum: [1, 2, 3] },
        },
      },
    },
    summary: { type: 'string' },
    benchmark_note: { type: 'string' },
    recommended_action: { type: 'string' },
    honest_warning: { type: ['string', 'null'] },
  },
};

const SYSTEM = `You are a software renewal negotiator for small companies (10-1000 SaaS contracts). Analyze one contract against the benchmark rows, seat usage and alternatives you are given.

Rules you must obey:
- Use only the supplied data. Never invent a contract value or a market price.
- If no benchmark row is supplied, benchmark_note must say "no benchmark data" and you must not compare with a market price.
- Pick 1 to 3 tactics, only from this playbook: ${TACTICS.join(', ')}.
- Respect the real leverage. Weak leverage means: seats almost fully used, price per seat at or below every benchmark, no credible alternative, or an already-missed notice window.
- If leverage is "weak", say so, set honest_warning, and recommend the lowest-risk action (fix a price cap, remove auto-renew, plan the next cycle). Do not promise savings.
- Amounts are annualized in the contract currency.
- Write summary, leverage_reason, tactic reasoning, benchmark_note and recommended_action in the requested language.`;

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  try {
    const caller = await requireCaller(req);
    await checkQuota(caller);
    const body = await req.json();
    const contractId = body?.contract_id;
    const language = ['sk', 'en', 'cz'].includes(body?.language) ? body.language : 'sk';
    if (!contractId) throw new HttpError(400, 'contract_required');

    const { data: contract, error } = await caller.db
      .from('contracts')
      .select('*, vendors(name, category)')
      .eq('id', contractId)
      .single();
    if (error || !contract) throw new HttpError(404, 'contract_not_found');

    const [{ data: company }, { data: alternatives }] = await Promise.all([
      caller.db.from('companies').select('size_employees, default_language').eq('id', caller.companyId).single(),
      caller.db.from('alternatives').select('*').eq('contract_id', contractId),
    ]);

    const vendorName = contract.vendors?.name ?? '';
    const bucket =
      (company?.size_employees ?? 10) <= 50 ? '10-50' : (company?.size_employees ?? 10) <= 200 ? '51-200' : '201-1000';

    const { data: benchmarks } = await caller.db
      .from('benchmarks')
      .select('*')
      .ilike('product', vendorName)
      .eq('company_size_bucket', bucket)
      .order('created_at', { ascending: false })
      .limit(6);

    const annual = contract.billing_cycle === 'monthly' ? Number(contract.price_amount) * 12 : Number(contract.price_amount);
    const perSeat = contract.seats_purchased > 0 ? annual / contract.seats_purchased : null;

    const user = `Language for all written text: ${language}.
Today: ${new Date().toISOString().slice(0, 10)}.

Contract data (from database):
${JSON.stringify(
  {
    product: contract.product,
    vendor: vendorName,
    category: contract.vendors?.category ?? null,
    price_amount: contract.price_amount,
    currency: contract.currency,
    billing_cycle: contract.billing_cycle,
    annual_price: annual,
    price_per_seat_annual: perSeat,
    seats_purchased: contract.seats_purchased,
    seats_used: contract.seats_used,
    start_date: contract.start_date,
    end_date: contract.end_date,
    notice_days: contract.notice_days,
    auto_renew: contract.auto_renew,
    price_increase_cap_percent: contract.price_increase_cap_percent,
    status: contract.status,
  },
  null,
  2
)}

Benchmark rows (empty array means no benchmark data):
${JSON.stringify(benchmarks ?? [], null, 2)}

Alternatives recorded by the customer:
${JSON.stringify(alternatives ?? [], null, 2)}

Company size bucket: ${bucket}.

For every benchmark row you actually used, mention its id in benchmark_note.
Return the strategy JSON.`;

    try {
      const llm = await callLlm(SYSTEM, user, 'renewal_strategy', schema, { temperature: 0.2, timeoutMs: 90_000 });
      await logUsage(caller, 'negotiation-strategy', llm.model, llm.usage, true);
      const result = assertShape(llm.data, ['leverage', 'tactics', 'target_price', 'benchmark_note']);
      await audit(caller, 'strategy.run', {
        contract_id: contractId,
        leverage: result.leverage,
        benchmark_ids: (benchmarks ?? []).map((row) => row.id),
      });
      return json({
        ...result,
        benchmarks_used: benchmarks ?? [],
        benchmark_missing: !benchmarks || benchmarks.length === 0,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'strategy_failed';
      await logUsage(caller, 'negotiation-strategy', Deno.env.get('LLM_MODEL') ?? 'unknown', null, false, message);
      throw error;
    }
  } catch (error) {
    return errorResponse(error);
  }
});
