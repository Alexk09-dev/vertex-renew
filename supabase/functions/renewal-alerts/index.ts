// Daily scheduled job. Creates in-app notifications and sends email alerts at
// T-120, T-90, T-60, T-30 and T-7 days before the notice deadline.
// Deduplicated by alert_log (unique contract_id + lead_days).
// Called by pg_cron with the service role key, or by hand with CRON_SECRET.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { errorResponse, json, preflight, reportToSentry, SUPABASE_URL } from '../_shared/mod.ts';

const DAY = 86_400_000;

function dateInTimezone(timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function addDays(iso: string, days: number): Date {
  return new Date(new Date(`${iso}T00:00:00Z`).getTime() + days * DAY);
}

function daysBetween(fromISO: string, toDate: Date): number {
  return Math.round((toDate.getTime() - new Date(`${fromISO}T00:00:00Z`).getTime()) / DAY);
}

const TEXT = {
  sk: {
    title: (vendor: string, days: number) => `${vendor}: výpovedná lehota o ${days} dní`,
    body: (product: string, end: string, deadline: string) =>
      `Zmluva ${product} končí ${end}. Výpovedná lehota je ${deadline}.`,
    cta: 'Otvorte Vertex Renew a pripravte rokovanie.',
  },
  en: {
    title: (vendor: string, days: number) => `${vendor}: notice deadline in ${days} days`,
    body: (product: string, end: string, deadline: string) =>
      `The ${product} contract ends on ${end}. The notice deadline is ${deadline}.`,
    cta: 'Open Vertex Renew and prepare the negotiation.',
  },
};

async function sendEmail(to: string[], subject: string, text: string): Promise<boolean> {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('ALERT_FROM_EMAIL') ?? 'alerts@example.com';
  if (!apiKey || to.length === 0) return false;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject, text }),
  });
  if (!response.ok) {
    void reportToSentry('renewal-alerts', `Resend failed: ${response.status} ${await response.text()}`);
  }
  return response.ok;
}

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const cronSecret = Deno.env.get('CRON_SECRET') ?? '';
  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!serviceKey || (bearer !== serviceKey && (!cronSecret || bearer !== cronSecret))) {
    return json({ error: 'unauthorized' }, 401);
  }

  const admin = createClient(SUPABASE_URL(), serviceKey, { auth: { persistSession: false } });

  try {
    const { data: contracts, error } = await admin
      .from('contracts')
      .select('id, company_id, product, end_date, notice_days, status, vendors(name, company_id), companies(name, alert_lead_days, timezone, default_language)')
      .neq('status', 'cancelled');

    if (error) throw new Error(error.message);

    const results: { contract_id: string; lead_days: number; channel: string }[] = [];
    const todayCache = new Map<string, string>();

    for (const contract of contracts ?? []) {
      if (contract.vendors?.company_id && contract.vendors.company_id !== contract.company_id) continue;

      const timezone = contract.companies?.timezone ?? 'Europe/Bratislava';
      if (!todayCache.has(timezone)) todayCache.set(timezone, dateInTimezone(timezone));
      const today = todayCache.get(timezone)!;

      const deadline = addDays(contract.end_date, -contract.notice_days);
      const daysLeft = daysBetween(today, deadline);
      if (daysLeft < 0) continue; // missed window: shown in the app, no alert

      const leads: number[] = (contract.companies?.alert_lead_days ?? [120, 90, 60, 30, 7])
        .slice()
        .sort((a: number, b: number) => a - b);
      // Current band only: the smallest lead that still covers the remaining days.
      const lead = leads.find((value) => daysLeft <= value);
      if (lead === undefined) continue;

      const { error: claimError } = await admin.from('alert_log').insert({
        company_id: contract.company_id,
        contract_id: contract.id,
        lead_days: lead,
        sent_on: today,
      });
      if (claimError) continue; // already alerted for this lead (or insert failed)

      const language = contract.companies?.default_language === 'en' ? 'en' : 'sk';
      const copy = TEXT[language];
      const vendorName = contract.vendors?.name ?? contract.product;
      const title = copy.title(vendorName, lead);
      const body = copy.body(contract.product, contract.end_date, deadline.toISOString().slice(0, 10));

      await admin.from('notifications').insert({
        company_id: contract.company_id,
        contract_id: contract.id,
        title,
        body,
        lead_days: lead,
      });
      results.push({ contract_id: contract.id, lead_days: lead, channel: 'in_app' });

      const { data: team } = await admin
        .from('team_members')
        .select('email')
        .eq('company_id', contract.company_id)
        .eq('status', 'active');

      const sent = await sendEmail(
        (team ?? []).map((member) => member.email),
        title,
        `${body}\n\n${copy.cta}\n${Deno.env.get('APP_URL') ?? ''}/contracts/${contract.id}`
      );
      if (sent) results.push({ contract_id: contract.id, lead_days: lead, channel: 'email' });
    }

    return json({ ok: true, alerts: results.length, results });
  } catch (error) {
    void reportToSentry('renewal-alerts', error instanceof Error ? error.message : 'alert_job_failed');
    return errorResponse(error);
  }
});
