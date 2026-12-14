-- Daily renewal alert job.
-- The Edge Function `renewal-alerts` is called from Supabase Cron every day at
-- 06:00 UTC (07:00/08:00 in Europe/Bratislava). The function deduplicates with
-- alert_log (unique per contract + lead time), so a missed run is safe.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Project URL and service role key are read from Supabase Vault when available.
-- After deploying, set them once:
--   select vault.create_secret('https://<project>.supabase.co', 'project_url');
--   select vault.create_secret('<service_role_key>', 'service_role_key');
do $$
declare
  project_url text;
  service_key text;
begin
  begin
    select decrypted_secret into project_url from vault.decrypted_secrets where name = 'project_url';
    select decrypted_secret into service_key from vault.decrypted_secrets where name = 'service_role_key';
  exception when others then
    project_url := null;
    service_key := null;
  end;

  if project_url is not null and service_key is not null then
    perform cron.unschedule('renewal-alerts-daily')
      where exists (select 1 from cron.job where jobname = 'renewal-alerts-daily');

    perform cron.schedule(
      'renewal-alerts-daily',
      '0 6 * * *',
      format(
        $job$select net.http_post(
          url := %L,
          headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || %L),
          body := '{}'::jsonb
        );$job$,
        project_url || '/functions/v1/renewal-alerts',
        service_key
      )
    );
  else
    raise notice 'pg_cron job not scheduled: add vault secrets project_url and service_role_key, then re-run this block.';
  end if;
end;
$$;

-- Also mark expired contracts once a day.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('mark-expired-contracts', '15 3 * * *', 'select public.mark_expired_contracts();');
  end if;
exception when others then
  raise notice 'mark-expired-contracts not scheduled: %', sqlerrm;
end;
$$;
