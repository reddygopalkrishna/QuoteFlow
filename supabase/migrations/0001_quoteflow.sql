create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

create type public.member_role as enum ('owner', 'operator');
create type public.enquiry_status as enum ('new', 'processing', 'needs_review', 'quote_ready', 'approved', 'follow_up_due');
create type public.quote_status as enum ('draft', 'ready', 'approved', 'sent_simulated', 'cancelled');
create type public.follow_up_status as enum ('open', 'done', 'dismissed');

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency char(3) not null default 'INR',
  timezone text not null default 'Asia/Kolkata',
  created_at timestamptz not null default now()
);

create table public.memberships (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null default 'operator',
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create table public.products (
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

create index products_business_name_trgm on public.products using gin (name gin_trgm_ops);
create index products_business_sku on public.products (business_id, sku);

create table public.policies (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  manager_approval_discount_percent numeric(5,2) not null default 0 check (manager_approval_discount_percent between 0 and 100),
  follow_up_hours integer not null default 24 check (follow_up_hours between 1 and 720),
  default_terms text,
  updated_at timestamptz not null default now()
);

create table public.enquiries (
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

create table public.enquiry_lines (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  raw_mention text not null,
  quantity integer not null check (quantity > 0),
  requested_unit text,
  product_id uuid references public.products(id) on delete set null,
  resolution_state text not null default 'unresolved' check (resolution_state in ('matched', 'ambiguous', 'unknown', 'insufficient_stock')),
  created_at timestamptz not null default now()
);

create table public.quotes (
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

create table public.quote_lines (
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

create table public.follow_up_tasks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  due_at timestamptz not null,
  status public.follow_up_status not null default 'open',
  assigned_to uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.agent_runs (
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

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  actor text not null,
  event_type text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index enquiries_business_status_created on public.enquiries (business_id, status, created_at desc);
create index follow_up_due on public.follow_up_tasks (business_id, due_at) where status = 'open';
create index activities_enquiry_created on public.activities (enquiry_id, created_at);

create function public.is_business_member(target_business uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.memberships m where m.business_id = target_business and m.user_id = auth.uid()) $$;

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

create policy "members can read own businesses" on public.businesses for select using (public.is_business_member(id));
create policy "members can read memberships" on public.memberships for select using (public.is_business_member(business_id));
create policy "members can manage products" on public.products for all using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));
create policy "members can manage policies" on public.policies for all using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));
create policy "members can manage enquiries" on public.enquiries for all using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));
create policy "members can access enquiry lines" on public.enquiry_lines for all using (exists (select 1 from public.enquiries e where e.id = enquiry_id and public.is_business_member(e.business_id))) with check (exists (select 1 from public.enquiries e where e.id = enquiry_id and public.is_business_member(e.business_id)));
create policy "members can manage quotes" on public.quotes for all using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));
create policy "members can access quote lines" on public.quote_lines for all using (exists (select 1 from public.quotes q where q.id = quote_id and public.is_business_member(q.business_id))) with check (exists (select 1 from public.quotes q where q.id = quote_id and public.is_business_member(q.business_id)));
create policy "members can manage follow ups" on public.follow_up_tasks for all using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));
create policy "members can read agent runs" on public.agent_runs for select using (public.is_business_member(business_id));
create policy "members can read activities" on public.activities for select using (public.is_business_member(business_id));
