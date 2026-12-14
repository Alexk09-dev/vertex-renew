-- Vertex Renew — production schema.
-- Multi-tenant: every tenant table carries company_id and is protected by RLS.
-- No demo rows are inserted here. Benchmarks are entered by the customer.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- types
create type billing_cycle_t as enum ('monthly', 'annual');
create type contract_status_t as enum ('active', 'negotiating', 'renewed', 'cancelled', 'expired');
create type contract_source_t as enum ('manual', 'invoice', 'email', 'csv');
create type negotiation_status_t as enum ('draft', 'awaiting_approval', 'sent', 'counter_received', 'closed');
create type message_direction_t as enum ('outbound', 'inbound');
create type message_status_t as enum ('draft', 'approved', 'sent');
create type confidence_t as enum ('low', 'medium', 'high');
create type leverage_t as enum ('strong', 'medium', 'weak');
create type company_size_bucket_t as enum ('10-50', '51-200', '201-1000');
create type team_role_t as enum ('owner', 'admin', 'member');
create type team_status_t as enum ('invited', 'active');

-- ---------------------------------------------------------------- companies
create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  size_employees int not null default 10 check (size_employees > 0),
  default_language text not null default 'sk' check (default_language in ('sk', 'en', 'cz')),
  timezone text not null default 'Europe/Bratislava',
  alert_lead_days int[] not null default '{120,90,60,30,7}',
  llm_daily_limit int not null default 100 check (llm_daily_limit between 1 and 100000),
  fee_rate numeric(5, 2) not null default 20 check (fee_rate between 0 and 100),
  created_at timestamptz not null default now()
);

-- One profile per auth user, points at exactly one company.
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  company_id uuid not null references companies on delete cascade,
  email text not null,
  role team_role_t not null default 'member',
  created_at timestamptz not null default now()
);

create table team_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  email text not null,
  role team_role_t not null default 'member',
  status team_status_t not null default 'invited',
  invite_token uuid not null default gen_random_uuid(),
  invited_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (company_id, email)
);

create unique index team_members_email_pending_idx
  on team_members (lower(email)) where status = 'invited';

-- ---------------------------------------------------------------- vendors
create table vendors (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  name text not null,
  website text,
  category text,
  created_at timestamptz not null default now(),
  unique (company_id, name)
);

-- ---------------------------------------------------------------- contracts
create table contracts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  vendor_id uuid not null references vendors on delete cascade,
  product text not null,
  price_amount numeric(12, 2) not null check (price_amount >= 0),
  currency text not null default 'EUR' check (currency in ('EUR', 'USD', 'CZK', 'GBP')),
  billing_cycle billing_cycle_t not null default 'annual',
  seats_purchased int not null default 0 check (seats_purchased >= 0),
  seats_used int check (seats_used >= 0),
  start_date date not null,
  end_date date not null,
  notice_days int not null default 30 check (notice_days >= 0),
  auto_renew boolean not null default true,
  price_increase_cap_percent numeric(5, 2) check (price_increase_cap_percent between 0 and 100),
  source contract_source_t not null default 'manual',
  document_path text,
  document_name text,
  notes text,
  status contract_status_t not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint end_after_start check (end_date >= start_date)
);

create index contracts_company_idx on contracts (company_id, end_date);
create index contracts_vendor_idx on contracts (vendor_id);

-- ---------------------------------------------------------------- negotiations
create table negotiations (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references contracts on delete cascade,
  status negotiation_status_t not null default 'draft',
  target_price numeric(12, 2),
  walkaway_price numeric(12, 2),
  tactics jsonb not null default '[]'::jsonb,
  original_price numeric(12, 2) not null,
  final_price numeric(12, 2),
  savings_amount numeric(12, 2),
  leverage leverage_t,
  leverage_reason text,
  savings_low numeric(12, 2),
  savings_high numeric(12, 2),
  strategy_summary text,
  benchmark_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

create index negotiations_contract_idx on negotiations (contract_id);

create table negotiation_messages (
  id uuid primary key default gen_random_uuid(),
  negotiation_id uuid not null references negotiations on delete cascade,
  direction message_direction_t not null,
  subject text not null,
  body text not null,
  status message_status_t not null default 'draft',
  language text not null default 'sk' check (language in ('sk', 'en', 'cz')),
  created_at timestamptz not null default now()
);

create index messages_negotiation_idx on negotiation_messages (negotiation_id);

-- ---------------------------------------------------------------- benchmarks (per company, entered by the customer)
create table benchmarks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  product text not null,
  tier text not null default '',
  company_size_bucket company_size_bucket_t not null default '51-200',
  price_per_seat numeric(10, 2) not null check (price_per_seat >= 0),
  currency text not null default 'EUR' check (currency in ('EUR', 'USD', 'CZK', 'GBP')),
  source text not null check (length(trim(source)) > 0),
  confidence confidence_t not null default 'medium',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index benchmarks_product_idx on benchmarks (company_id, lower(product));

-- ---------------------------------------------------------------- alternatives
create table alternatives (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references contracts on delete cascade,
  alt_product text not null,
  alt_price_per_seat numeric(10, 2) not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- audit events
create table events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  actor_id uuid references auth.users on delete set null,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index events_company_idx on events (company_id, created_at desc);

-- ---------------------------------------------------------------- notifications
create table notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  contract_id uuid references contracts on delete cascade,
  title text not null,
  body text not null,
  lead_days int not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index notifications_company_idx on notifications (company_id, read, created_at desc);

-- One row per (contract, lead). The job can never alert twice for the same lead time.
create table alert_log (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  contract_id uuid not null references contracts on delete cascade,
  lead_days int not null,
  sent_on date not null default current_date,
  channel text not null default 'in_app',
  unique (contract_id, lead_days)
);

-- ---------------------------------------------------------------- LLM cost control
create table llm_usage (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  user_id uuid references auth.users on delete set null,
  function_name text not null,
  model text not null,
  prompt_tokens int not null default 0,
  completion_tokens int not null default 0,
  ok boolean not null default true,
  error text,
  created_at timestamptz not null default now()
);

create index llm_usage_company_day_idx on llm_usage (company_id, created_at desc);

-- ---------------------------------------------------------------- feedback
create table feedback (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies on delete cascade,
  user_id uuid references auth.users on delete set null,
  message text not null check (length(trim(message)) > 0),
  page text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- helpers
create or replace function public.current_company_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select company_id from profiles where id = auth.uid();
$$;

create or replace function public.current_role()
returns team_role_t
language sql
stable
security definer
set search_path = public
as $$
  select role from profiles where id = auth.uid();
$$;

create or replace function public.shares_company_of_contract(target_contract uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from contracts c
    where c.id = target_contract and c.company_id = public.current_company_id()
  );
$$;

create or replace function public.shares_company_of_negotiation(target_negotiation uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from negotiations n
    join contracts c on c.id = n.contract_id
    where n.id = target_negotiation and c.company_id = public.current_company_id()
  );
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger contracts_touch before update on contracts
for each row execute function public.touch_updated_at();

create trigger benchmarks_touch before update on benchmarks
for each row execute function public.touch_updated_at();

-- Savings are computed in the database so a client cannot post a wrong number.
create or replace function public.compute_savings()
returns trigger language plpgsql as $$
declare
  v_cycle billing_cycle_t;
begin
  if new.status = 'closed' and new.final_price is not null then
    select billing_cycle into v_cycle from contracts where id = new.contract_id;
    new.savings_amount := greatest(
      0,
      round(new.original_price - case when v_cycle = 'monthly' then new.final_price * 12 else new.final_price end)
    );
    new.closed_at := coalesce(new.closed_at, now());
  end if;
  return new;
end;
$$;

create trigger negotiations_savings before insert or update on negotiations
for each row execute function public.compute_savings();

-- Mark contracts with auto_renew = false past their end date as expired.
create or replace function public.mark_expired_contracts()
returns int language plpgsql security definer set search_path = public as $$
declare
  affected int;
begin
  update contracts
     set status = 'expired'
   where auto_renew = false
     and end_date < current_date
     and status in ('active', 'renewed');
  get diagnostics affected = row_count;
  return affected;
end;
$$;

-- Daily LLM quota check used by Edge Functions (service role).
create or replace function public.llm_calls_today(target_company uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from llm_usage
  where company_id = target_company
    and created_at >= date_trunc('day', now());
$$;

-- GDPR: delete the caller's company and all related rows.
create or replace function public.delete_my_company()
returns void language plpgsql security definer set search_path = public as $$
declare
  target uuid := public.current_company_id();
begin
  if target is null then
    raise exception 'no_company';
  end if;
  delete from companies where id = target;
  delete from profiles where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_company() from public;
grant execute on function public.delete_my_company() to authenticated;

-- ---------------------------------------------------------------- RLS
alter table companies enable row level security;
alter table profiles enable row level security;
alter table team_members enable row level security;
alter table vendors enable row level security;
alter table contracts enable row level security;
alter table negotiations enable row level security;
alter table negotiation_messages enable row level security;
alter table benchmarks enable row level security;
alter table alternatives enable row level security;
alter table events enable row level security;
alter table notifications enable row level security;
alter table alert_log enable row level security;
alter table llm_usage enable row level security;
alter table feedback enable row level security;

create policy companies_select on companies for select
  using (id = public.current_company_id());
create policy companies_update on companies for update
  using (id = public.current_company_id()) with check (id = public.current_company_id());

create policy profiles_self on profiles for all
  using (id = auth.uid()) with check (id = auth.uid());

create policy team_select on team_members for select using (company_id = public.current_company_id());
create policy team_insert on team_members for insert with check (
  company_id = public.current_company_id() and public.current_role() in ('owner', 'admin')
);
create policy team_update on team_members for update
  using (company_id = public.current_company_id() and public.current_role() in ('owner', 'admin'))
  with check (company_id = public.current_company_id());
create policy team_delete on team_members for delete
  using (company_id = public.current_company_id() and public.current_role() in ('owner', 'admin'));

create policy vendors_all on vendors for all
  using (company_id = public.current_company_id()) with check (company_id = public.current_company_id());

create policy contracts_select on contracts for select using (company_id = public.current_company_id());
create policy contracts_insert on contracts for insert with check (company_id = public.current_company_id());
create policy contracts_update on contracts for update
  using (company_id = public.current_company_id()) with check (company_id = public.current_company_id());
create policy contracts_delete on contracts for delete using (company_id = public.current_company_id());

create policy negotiations_all on negotiations for all
  using (public.shares_company_of_contract(contract_id))
  with check (public.shares_company_of_contract(contract_id));

create policy messages_all on negotiation_messages for all
  using (public.shares_company_of_negotiation(negotiation_id))
  with check (public.shares_company_of_negotiation(negotiation_id));

create policy alternatives_all on alternatives for all
  using (public.shares_company_of_contract(contract_id))
  with check (public.shares_company_of_contract(contract_id));

create policy benchmarks_all on benchmarks for all
  using (company_id = public.current_company_id()) with check (company_id = public.current_company_id());

create policy events_select on events for select using (company_id = public.current_company_id());
create policy events_insert on events for insert with check (company_id = public.current_company_id());

create policy notifications_all on notifications for all
  using (company_id = public.current_company_id()) with check (company_id = public.current_company_id());

create policy alert_log_select on alert_log for select using (company_id = public.current_company_id());

create policy llm_usage_select on llm_usage for select using (company_id = public.current_company_id());

create policy feedback_insert on feedback for insert with check (company_id = public.current_company_id());
create policy feedback_select on feedback for select using (company_id = public.current_company_id());

-- ---------------------------------------------------------------- new user bootstrap
-- If the email has a pending invite, join that company as the invited role.
-- Otherwise create a new company and make the user its owner.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  new_company uuid;
  invite record;
begin
  select * into invite from team_members
   where lower(email) = lower(new.email) and status = 'invited'
   limit 1;

  if invite.id is not null then
    update team_members
       set status = 'active', accepted_at = now()
     where id = invite.id;
    insert into profiles (id, company_id, email, role)
      values (new.id, invite.company_id, new.email, invite.role);
    return new;
  end if;

  insert into companies (name)
    values (coalesce(nullif(trim(new.raw_user_meta_data->>'company_name'), ''), 'Nová firma'))
    returning id into new_company;

  insert into profiles (id, company_id, email, role) values (new.id, new_company, new.email, 'owner');
  insert into team_members (company_id, email, role, status, accepted_at)
    values (new_company, new.email, 'owner', 'active', now());
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();
