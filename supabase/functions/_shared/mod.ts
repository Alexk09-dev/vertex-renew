// Shared helpers for all Vertex Renew Edge Functions (Deno runtime).
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export function preflight(req: Request): Response | null {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  return null;
}

export const SUPABASE_URL = (): string => Deno.env.get('SUPABASE_URL') ?? '';
const ANON_KEY = (): string => Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SERVICE_KEY = (): string => Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

export const APP_VERSION = '1.0.0';

export interface Caller {
  userId: string;
  email: string;
  companyId: string;
  role: 'owner' | 'admin' | 'member';
  /** RLS-scoped client for this user. Use it for all tenant reads. */
  db: SupabaseClient;
  /** Service-role client. Only for quota/logging and admin tasks. */
  admin: SupabaseClient;
}

/** Verifies the JWT and resolves the caller's company. Throws on failure. */
export async function requireCaller(req: Request): Promise<Caller> {
  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'unauthorized');

  const db = createClient(SUPABASE_URL(), ANON_KEY(), {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'unauthorized');

  const { data: profile, error: profileError } = await db
    .from('profiles')
    .select('company_id, role, email')
    .eq('id', data.user.id)
    .single();
  if (profileError || !profile) throw new HttpError(403, 'no_company');

  const admin = createClient(SUPABASE_URL(), SERVICE_KEY(), { auth: { persistSession: false } });
  return {
    userId: data.user.id,
    email: profile.email ?? data.user.email ?? '',
    companyId: profile.company_id,
    role: profile.role,
    db,
    admin,
  };
}

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message?: string) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) return json({ error: error.code, message: error.message }, error.status);
  const message = error instanceof Error ? error.message : 'unknown_error';
  void reportToSentry('edge_function', message);
  return json({ error: 'internal_error', message }, 500);
}

/** Daily per-company LLM quota. Returns the limit and current usage. */
export async function checkQuota(caller: Caller): Promise<{ used: number; limit: number }> {
  const { data: company } = await caller.admin
    .from('companies')
    .select('llm_daily_limit')
    .eq('id', caller.companyId)
    .single();
  const limit = company?.llm_daily_limit ?? 100;
  const { count } = await caller.admin
    .from('llm_usage')
    .select('id', { count: 'exact', head: true })
    .eq('company_id', caller.companyId)
    .gte('created_at', new Date(new Date().toISOString().slice(0, 10)).toISOString());
  const used = count ?? 0;
  if (used >= limit) {
    throw new HttpError(429, 'llm_daily_limit_reached', `Daily AI limit reached: ${used}/${limit}`);
  }
  return { used, limit };
}

export async function logUsage(
  caller: Caller,
  functionName: string,
  model: string,
  usage: { prompt_tokens?: number; completion_tokens?: number } | null,
  ok: boolean,
  error?: string
): Promise<void> {
  await caller.admin.from('llm_usage').insert({
    company_id: caller.companyId,
    user_id: caller.userId,
    function_name: functionName,
    model,
    prompt_tokens: usage?.prompt_tokens ?? 0,
    completion_tokens: usage?.completion_tokens ?? 0,
    ok,
    error: error ?? null,
  });
}

export async function audit(
  caller: Caller,
  type: string,
  payload: Record<string, unknown>
): Promise<void> {
  await caller.db.from('events').insert({
    company_id: caller.companyId,
    actor_id: caller.userId,
    type,
    payload,
  });
}

export interface LlmOptions {
  images?: { mime: string; base64: string }[];
  temperature?: number;
  timeoutMs?: number;
}

export interface LlmResult {
  data: unknown;
  model: string;
  usage: { prompt_tokens?: number; completion_tokens?: number } | null;
}

/** Provider-agnostic chat call. The API key never leaves the server. */
export async function callLlm(
  system: string,
  user: string,
  schemaName: string,
  schema: Record<string, unknown>,
  options: LlmOptions = {}
): Promise<LlmResult> {
  const baseUrl = (Deno.env.get('LLM_BASE_URL') ?? 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = Deno.env.get('LLM_MODEL') ?? 'gpt-4o-mini';
  const apiKey = Deno.env.get('LLM_API_KEY');
  if (!apiKey) throw new HttpError(500, 'llm_not_configured', 'LLM_API_KEY is not set');

  const content: unknown = options.images?.length
    ? [
        { type: 'text', text: user },
        ...options.images.map((image) => ({
          type: 'image_url',
          image_url: { url: `data:${image.mime};base64,${image.base64}` },
        })),
      ]
    : user;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 60_000);

  let lastError: unknown = null;
  try {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          temperature: options.temperature ?? 0.2,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content },
          ],
          response_format: {
            type: 'json_schema',
            json_schema: { name: schemaName, strict: true, schema },
          },
        }),
      });

      if (!response.ok) {
        const text = await response.text();
        if (response.status === 429 || response.status >= 500) {
          lastError = new HttpError(502, 'llm_unavailable', `LLM ${response.status}: ${text.slice(0, 300)}`);
          continue;
        }
        throw new HttpError(502, 'llm_rejected', `LLM ${response.status}: ${text.slice(0, 300)}`);
      }

      const payload = await response.json();
      const raw = payload?.choices?.[0]?.message?.content;
      if (typeof raw !== 'string') throw new HttpError(502, 'llm_empty', 'LLM returned no content');
      try {
        return { data: JSON.parse(raw), model, usage: payload?.usage ?? null };
      } catch {
        lastError = new HttpError(502, 'llm_invalid_json', 'LLM returned invalid JSON');
        continue;
      }
    } catch (error) {
      if (error instanceof HttpError && error.code === 'llm_rejected') throw error;
      lastError = error;
      if (controller.signal.aborted) break;
    }
  }
  } finally {
    clearTimeout(timer);
  }

  if (lastError instanceof HttpError) throw lastError;
  const message = lastError instanceof Error ? lastError.message : 'llm_failed';
  throw new HttpError(504, controller.signal.aborted ? 'llm_timeout' : 'llm_failed', message);
}

export function assertShape(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object') throw new HttpError(502, 'invalid_shape', 'Payload is not an object');
  const record = value as Record<string, unknown>;
  for (const key of keys) {
    if (!(key in record)) throw new HttpError(502, 'invalid_shape', `Missing key: ${key}`);
  }
  return record;
}

/** Optional Sentry reporting through the store endpoint. No-op without a DSN. */
export async function reportToSentry(context: string, message: string): Promise<void> {
  const dsn = Deno.env.get('SENTRY_DSN');
  if (!dsn) return;
  try {
    const match = dsn.match(/^https:\/\/([^@]+)@([^/]+)\/(\d+)$/);
    if (!match) return;
    const [, key, host, projectId] = match;
    await fetch(`https://${host}/api/${projectId}/store/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Sentry-Auth': `Sentry sentry_key=${key}, sentry_version=7` },
      body: JSON.stringify({
        message,
        level: 'error',
        platform: 'javascript',
        tags: { context },
        timestamp: new Date().toISOString(),
      }),
    });
  } catch {
    // monitoring must never break the request
  }
}

export const SYSTEM_ROLE_HEADERS = (): Record<string, string> => {
  const key = SERVICE_KEY();
  return { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
};

export async function rest(path: string, init: RequestInit = {}): Promise<Response> {
  return await fetch(`${SUPABASE_URL()}/rest/v1/${path}`, {
    ...init,
    headers: { ...SYSTEM_ROLE_HEADERS(), Prefer: 'return=minimal', ...(init.headers ?? {}) },
  });
}
