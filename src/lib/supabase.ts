import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(url && anonKey);

if (!isSupabaseConfigured) {
  // Fail loudly: the app has no local demo mode.
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env.');
}

export const supabase = createClient(url ?? 'http://127.0.0.1:54321', anonKey ?? 'missing-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export type EdgeFunctionName =
  | 'extract-contract'
  | 'negotiation-strategy'
  | 'draft-negotiation-message'
  | 'analyze-vendor-reply'
  | 'invite-member'
  | 'delete-company'
  | 'health';

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 500) {
    super(message || code);
    this.code = code;
    this.status = status;
  }
}

/** Calls an Edge Function and turns error bodies into typed ApiError. */
export async function invokeEdge<T>(name: EdgeFunctionName, payload: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, {
    body: (payload ?? {}) as Record<string, unknown>,
  });

  if (error) {
    // FunctionsHttpError carries the raw response body in `context`.
    const context = (error as { context?: Response }).context;
    if (context && typeof context.json === 'function') {
      try {
        const body = (await context.json()) as { error?: string; message?: string };
        throw new ApiError(body.error ?? 'edge_function_failed', body.message ?? error.message, context.status);
      } catch (parseError) {
        if (parseError instanceof ApiError) throw parseError;
      }
    }
    throw new ApiError('edge_function_failed', error.message);
  }

  if (data && typeof data === 'object' && 'error' in (data as Record<string, unknown>)) {
    const body = data as { error: string; message?: string };
    throw new ApiError(body.error, body.message ?? body.error);
  }
  return data as T;
}

export const STORAGE_BUCKET = 'contract-documents';

export function documentPath(companyId: string, fileName: string): string {
  const safe = fileName.replace(/[^\w.\-]+/g, '_').slice(-80);
  return `${companyId}/${crypto.randomUUID()}-${safe}`;
}
