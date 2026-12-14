// GET /functions/v1/health -> deployment check. No secrets are returned.
import { APP_VERSION, corsHeaders, json, preflight, SUPABASE_URL } from '../_shared/mod.ts';

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  if (req.method !== 'GET' && req.method !== 'POST') {
    return new Response('method not allowed', { status: 405, headers: corsHeaders });
  }

  const checks: Record<string, boolean> = {
    supabase_url: Boolean(SUPABASE_URL()),
    llm_key: Boolean(Deno.env.get('LLM_API_KEY')),
    email_key: Boolean(Deno.env.get('RESEND_API_KEY')),
  };

  let db = false;
  try {
    const response = await fetch(`${SUPABASE_URL()}/rest/v1/`, {
      headers: { apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '' },
    });
    db = response.ok;
  } catch {
    db = false;
  }
  checks.database = db;

  const ok = checks.supabase_url && checks.llm_key && db;
  return json({ ok, version: APP_VERSION, checks, time: new Date().toISOString() }, ok ? 200 : 503);
});
