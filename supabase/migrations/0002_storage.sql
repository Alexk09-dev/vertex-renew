-- Private storage for source documents, one folder per company.
-- Path convention: <company_id>/<uuid>-<filename>

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'contract-documents',
  'contract-documents',
  false,
  26214400, -- 25 MB
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'message/rfc822', 'text/plain']
)
on conflict (id) do nothing;

create policy "company can read own documents"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'contract-documents'
    and (storage.foldername(name))[1] = public.current_company_id()::text
  );

create policy "company can upload own documents"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'contract-documents'
    and (storage.foldername(name))[1] = public.current_company_id()::text
  );

create policy "company can update own documents"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'contract-documents'
    and (storage.foldername(name))[1] = public.current_company_id()::text
  );

create policy "company can delete own documents"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'contract-documents'
    and (storage.foldername(name))[1] = public.current_company_id()::text
  );
