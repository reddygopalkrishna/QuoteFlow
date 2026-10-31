-- ==============================================================================
-- QUOTEFLOW IDEMPOTENT DATABASE SETUP
-- Safe to run multiple times without "already exists" errors.
-- ==============================================================================

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- Safe custom ENUM types
do $$ begin
  create type public.member_role as enum ('owner', 'operator');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.enquiry_status as enum ('new', 'processing', 'needs_review', 'quote_ready', 'approved', 'follow_up_due');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.quote_status as enum ('draft', 'ready', 'approved', 'sent_simulated', 'cancelled');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.follow_up_status as enum ('open', 'done', 'dismissed');
exception
  when duplicate_object then null;
end $$;

-- Tables
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency char(3) not null default 'INR',
  timezone text not null default 'Asia/Kolkata',
  created_at timestamptz not null default now()
);

create table if not exists public.memberships (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null default 'operator',
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  sku text not null,
  name text not null,
  aliases text[] not null default '{}',
  unit text not null default 'piece',
  unit_price numeric(14,2) not null check (unit_price >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (business_id, sku)
);

create index if not exists products_business_name_trgm on public.products using gin (name gin_trgm_ops);
create index if not exists products_business_sku on public.products (business_id, sku);

create table if not exists public.policies (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  manager_approval_discount_percent numeric(5,2) not null default 0 check (manager_approval_discount_percent between 0 and 100),
  follow_up_hours integer not null default 24 check (follow_up_hours between 1 and 720),
  default_terms text,
  updated_at timestamptz not null default now()
);

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  retailer_name text not null default 'New retailer',
  source text not null default 'web_demo' check (source in ('web_demo', 'whatsapp', 'manual')),
  original_message text not null,
  transcript text,
  language text not null default 'English',
  status public.enquiry_status not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.enquiry_lines (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  raw_mention text not null,
  quantity integer not null check (quantity > 0),
  requested_unit text,
  product_id uuid references public.products(id) on delete set null,
  resolution_state text not null default 'unresolved' check (resolution_state in ('matched', 'ambiguous', 'unknown', 'insufficient_stock')),
  created_at timestamptz not null default now()
);

create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  enquiry_id uuid not null unique references public.enquiries(id) on delete cascade,
  status public.quote_status not null default 'draft',
  currency char(3) not null default 'INR',
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  sent_simulated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.quote_lines (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name_snapshot text not null,
  sku_snapshot text,
  quantity integer not null check (quantity > 0),
  unit text not null,
  unit_price_snapshot numeric(14,2) not null check (unit_price_snapshot >= 0),
  line_total numeric(14,2) not null check (line_total >= 0)
);

create table if not exists public.follow_up_tasks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  due_at timestamptz not null,
  status public.follow_up_status not null default 'open',
  assigned_to uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  provider text not null,
  model text not null,
  state text not null,
  error_code text,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  actor text not null,
  event_type text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists enquiries_business_status_created on public.enquiries (business_id, status, created_at desc);
create index if not exists follow_up_due on public.follow_up_tasks (business_id, due_at) where status = 'open';
create index if not exists activities_enquiry_created on public.activities (enquiry_id, created_at);

-- Enable RLS on all tables
alter table public.businesses enable row level security;
alter table public.memberships enable row level security;
alter table public.products enable row level security;
alter table public.policies enable row level security;
alter table public.enquiries enable row level security;
alter table public.enquiry_lines enable row level security;
alter table public.quotes enable row level security;
alter table public.quote_lines enable row level security;
alter table public.follow_up_tasks enable row level security;
alter table public.agent_runs enable row level security;
alter table public.activities enable row level security;

-- Tenant bootstrap columns
alter table public.businesses add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.enquiries add column if not exists reply_draft text;

-- Helper schema
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Helper functions
create or replace function private.is_business_member(target_business uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.business_id = target_business and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_business_owner(target_business uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.business_id = target_business
      and m.user_id = (select auth.uid())
      and m.role = 'owner'
  );
$$;

revoke all on function private.is_business_member(uuid) from public, anon;
revoke all on function private.is_business_owner(uuid) from public, anon;
grant execute on function private.is_business_member(uuid) to authenticated;
grant execute on function private.is_business_owner(uuid) to authenticated;

create or replace function public.create_business_workspace(workspace_name text)
returns uuid language plpgsql security invoker set search_path = ''
as $$
declare
  new_business_id uuid;
  current_user_id uuid := (select auth.uid());
  clean_name text := btrim(workspace_name);
begin
  if current_user_id is null then
    raise exception 'Sign in is required to create a workspace';
  end if;
  if clean_name is null or char_length(clean_name) < 2 or char_length(clean_name) > 120 then
    raise exception 'Workspace name must be between 2 and 120 characters';
  end if;

  insert into public.businesses (name, created_by) values (clean_name, current_user_id)
    returning id into new_business_id;
  insert into public.memberships (business_id, user_id, role)
    values (new_business_id, current_user_id, 'owner');
  insert into public.policies (business_id) values (new_business_id);
  return new_business_id;
end;
$$;

create or replace function public.seed_demo_catalogue(target_business uuid)
returns integer language plpgsql security invoker set search_path = ''
as $$
declare
  inserted_count integer;
begin
  if not private.is_business_owner(target_business) then
    raise exception 'Only a workspace owner can load the sample catalogue';
  end if;

  insert into public.products (business_id, sku, name, aliases, unit, unit_price, stock_quantity)
  values
    (target_business, 'LGT-009', 'LED Bulb 9W', array['led bulb','led bulbs','9w bulb','bulb'], 'piece', 85, 120),
    (target_business, 'FAN-1200', 'Ceiling Fan 1200mm', array['ceiling fan','ceiling fans','fan','1200mm fan'], 'piece', 2850, 24),
    (target_business, 'SWB-008', 'Modular Switchboard 8M', array['switchboard','switch boards','8 module board','modular board'], 'piece', 310, 80),
    (target_business, 'WIRE-090', 'Copper Wire 1.5 sq mm (90m)', array['copper wire','wire 1.5','1.5 sq mm wire','wire roll'], 'roll', 1740, 16),
    (target_business, 'MCB-032', 'MCB 32A Single Pole', array['mcb','32 amp mcb','single pole breaker'], 'piece', 185, 42),
    (target_business, 'LGT-T20', 'LED Batten 20W', array['led batten','tube light','batten light'], 'piece', 240, 55)
  on conflict (business_id, sku) do nothing;

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

revoke all on function public.create_business_workspace(text) from public, anon;
revoke all on function public.seed_demo_catalogue(uuid) from public, anon;
grant execute on function public.create_business_workspace(text) to authenticated;
grant execute on function public.seed_demo_catalogue(uuid) to authenticated;

-- Policies (drop existing first to prevent duplicate policy errors)
drop policy if exists "members and creators can read businesses" on public.businesses;
drop policy if exists "members can read own businesses" on public.businesses;
drop policy if exists "signed-in users can create own businesses" on public.businesses;
create policy "members and creators can read businesses" on public.businesses for select
  using (created_by = (select auth.uid()) or private.is_business_member(id));
create policy "signed-in users can create own businesses" on public.businesses for insert to authenticated
  with check (created_by = (select auth.uid()));

drop policy if exists "members can read memberships" on public.memberships;
drop policy if exists "creator can add self as workspace owner" on public.memberships;
create policy "members can read memberships" on public.memberships for select to authenticated
  using (private.is_business_member(business_id));
create policy "creator can add self as workspace owner" on public.memberships for insert to authenticated
  with check (
    user_id = (select auth.uid()) and role = 'owner'
    and exists (select 1 from public.businesses b where b.id = business_id and b.created_by = (select auth.uid()))
  );

drop policy if exists "owners can manage products" on public.products;
drop policy if exists "members can read products" on public.products;
drop policy if exists "members can manage products" on public.products;
create policy "owners can manage products" on public.products for all to authenticated
  using (private.is_business_owner(business_id))
  with check (private.is_business_owner(business_id));
create policy "members can read products" on public.products for select to authenticated
  using (private.is_business_member(business_id));

drop policy if exists "owners can manage policies" on public.policies;
drop policy if exists "members can read policies" on public.policies;
drop policy if exists "members can manage policies" on public.policies;
create policy "owners can manage policies" on public.policies for all to authenticated
  using (private.is_business_owner(business_id))
  with check (private.is_business_owner(business_id));
create policy "members can read policies" on public.policies for select to authenticated
  using (private.is_business_member(business_id));

drop policy if exists "members can manage enquiries" on public.enquiries;
create policy "members can manage enquiries" on public.enquiries for all to authenticated
  using (private.is_business_member(business_id))
  with check (private.is_business_member(business_id));

drop policy if exists "members can access enquiry lines" on public.enquiry_lines;
create policy "members can access enquiry lines" on public.enquiry_lines for all to authenticated
  using (exists (select 1 from public.enquiries e where e.id = enquiry_id and private.is_business_member(e.business_id)))
  with check (exists (select 1 from public.enquiries e where e.id = enquiry_id and private.is_business_member(e.business_id)));

drop policy if exists "members can manage quotes" on public.quotes;
create policy "members can manage quotes" on public.quotes for all to authenticated
  using (private.is_business_member(business_id))
  with check (private.is_business_member(business_id));

drop policy if exists "members can access quote lines" on public.quote_lines;
create policy "members can access quote lines" on public.quote_lines for all to authenticated
  using (exists (select 1 from public.quotes q where q.id = quote_id and private.is_business_member(q.business_id)))
  with check (exists (select 1 from public.quotes q where q.id = quote_id and private.is_business_member(q.business_id)));

drop policy if exists "members can manage follow ups" on public.follow_up_tasks;
create policy "members can manage follow ups" on public.follow_up_tasks for all to authenticated
  using (private.is_business_member(business_id))
  with check (private.is_business_member(business_id));

drop policy if exists "members can read agent runs" on public.agent_runs;
create policy "members can read agent runs" on public.agent_runs for select to authenticated
  using (private.is_business_member(business_id));

drop policy if exists "members can read activities" on public.activities;
create policy "members can read activities" on public.activities for select to authenticated
  using (private.is_business_member(business_id));

drop policy if exists "members can write activities" on public.activities;
create policy "members can write activities" on public.activities for insert to authenticated
  with check (private.is_business_member(business_id));

drop policy if exists "members can create agent runs" on public.agent_runs;
create policy "members can create agent runs" on public.agent_runs for insert to authenticated
  with check (private.is_business_member(business_id));

-- Auto-update triggers
create or replace function public.set_updated_at()
returns trigger language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists trg_policies_updated_at on public.policies;
create trigger trg_policies_updated_at
  before update on public.policies
  for each row execute function public.set_updated_at();

drop trigger if exists trg_enquiries_updated_at on public.enquiries;
create trigger trg_enquiries_updated_at
  before update on public.enquiries
  for each row execute function public.set_updated_at();

drop trigger if exists trg_quotes_updated_at on public.quotes;
create trigger trg_quotes_updated_at
  before update on public.quotes
  for each row execute function public.set_updated_at();
