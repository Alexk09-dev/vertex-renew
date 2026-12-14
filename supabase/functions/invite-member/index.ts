// POST { email, role } -> creates the invite row and sends a Supabase invite email.
import {
  audit,
  errorResponse,
  HttpError,
  json,
  preflight,
  requireCaller,
} from '../_shared/mod.ts';

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  try {
    const caller = await requireCaller(req);
    if (caller.role !== 'owner' && caller.role !== 'admin') throw new HttpError(403, 'forbidden');

    const body = await req.json();
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const role = body?.role === 'admin' || body?.role === 'owner' ? body.role : 'member';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'invalid_email');

    const { error: insertError } = await caller.db.from('team_members').insert({
      company_id: caller.companyId,
      email,
      role,
      status: 'invited',
    });
    if (insertError) {
      if (insertError.code === '23505') throw new HttpError(409, 'already_invited');
      throw new HttpError(400, 'insert_failed', insertError.message);
    }

    const appUrl = Deno.env.get('APP_URL') ?? '';
    const { error: inviteError } = await caller.admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: appUrl ? `${appUrl}/auth?invited=1` : undefined,
    });

    await audit(caller, 'team.invited', { email, role });

    if (inviteError) {
      // The row stays so the owner can resend. The user may already exist.
      return json({ ok: false, warning: 'invite_email_failed', message: inviteError.message }, 200);
    }
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
});
