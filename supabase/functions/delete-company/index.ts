// POST {} -> deletes the caller's company, all tenant rows, documents and users.
// Only an owner may call this. This is the GDPR "delete everything" action.
import {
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
    if (caller.role !== 'owner') throw new HttpError(403, 'owner_only');

    const { data: profiles } = await caller.admin
      .from('profiles')
      .select('id')
      .eq('company_id', caller.companyId);

    const { data: files } = await caller.admin.storage
      .from('contract-documents')
      .list(caller.companyId, { limit: 1000 });
    if (files?.length) {
      await caller.admin.storage
        .from('contract-documents')
        .remove(files.map((file) => `${caller.companyId}/${file.name}`));
    }

    const { error } = await caller.db.rpc('delete_my_company');
    if (error) throw new HttpError(500, 'delete_failed', error.message);

    for (const profile of profiles ?? []) {
      await caller.admin.auth.admin.deleteUser(profile.id);
    }

    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
});
