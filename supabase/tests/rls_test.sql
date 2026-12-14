-- Cross-company isolation test.
-- Run with: psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
-- The script rolls back everything it creates and fails loudly on any leak.

begin;

-- Two companies and two auth users, created with the superuser role.
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at)
values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@rls.test', now(), now(), now()),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@rls.test', now(), now(), now());

insert into companies (id, name) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Company A'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Company B');

-- Remove the auto-created profiles/companies from the signup trigger, then link explicitly.
delete from profiles where id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222');
delete from companies where name = 'Nová firma';

insert into profiles (id, company_id, email, role) values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@rls.test', 'owner'),
  ('22222222-2222-4222-8222-222222222222', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b@rls.test', 'owner');

insert into vendors (id, company_id, name) values
  ('a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Vendor A'),
  ('b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Vendor B');

insert into contracts (company_id, vendor_id, product, price_amount, seats_purchased, start_date, end_date)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1', 'Plan A', 1000, 10, current_date - 100, current_date + 265),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1', 'Plan B', 2000, 20, current_date - 100, current_date + 265);

insert into benchmarks (company_id, product, price_per_seat, source) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Vendor A', 100, 'test'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Vendor B', 200, 'test');

insert into notifications (company_id, title, body, lead_days)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B only', 'secret', 30);

-- Act as user A.
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';

do $$
declare
  visible int;
  blocked boolean;
begin
  select count(*) into visible from contracts;
  if visible <> 1 then
    raise exception 'RLS FAIL: user A sees % contracts, expected 1', visible;
  end if;

  select count(*) into visible from contracts where company_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  if visible <> 0 then
    raise exception 'RLS FAIL: user A sees company B contracts';
  end if;

  select count(*) into visible from vendors;
  if visible <> 1 then
    raise exception 'RLS FAIL: user A sees % vendors, expected 1', visible;
  end if;

  select count(*) into visible from benchmarks;
  if visible <> 1 then
    raise exception 'RLS FAIL: user A sees % benchmarks, expected 1', visible;
  end if;

  select count(*) into visible from notifications;
  if visible <> 0 then
    raise exception 'RLS FAIL: user A sees company B notifications';
  end if;

  blocked := false;
  begin
    insert into contracts (company_id, vendor_id, product, price_amount, seats_purchased, start_date, end_date)
    values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1', 'Injected', 1, 1, current_date, current_date + 30);
  exception when others then
    blocked := true;
  end;
  if not blocked then
    raise exception 'RLS FAIL: user A inserted a contract for company B';
  end if;

  -- Updating another company's row must touch zero rows.
  update contracts set product = 'hacked' where company_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  if found then
    raise exception 'RLS FAIL: user A updated a company B contract';
  end if;

  if (select count(*) from companies) <> 1 then
    raise exception 'RLS FAIL: user A sees more than one company';
  end if;
end;
$$;

reset role;

-- Act as user B and prove the data is still intact and invisible to A.
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}';

do $$
declare
  visible int;
begin
  select count(*) into visible from contracts;
  if visible <> 1 then
    raise exception 'RLS FAIL: user B sees % contracts, expected 1', visible;
  end if;
  if (select product from contracts limit 1) <> 'Plan B' then
    raise exception 'RLS FAIL: user B does not see its own contract';
  end if;
end;
$$;

reset role;

rollback;

select 'RLS OK: cross-company reads and writes are blocked' as result;
