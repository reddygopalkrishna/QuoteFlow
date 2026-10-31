-- Tenant bootstrap. Workspace creation runs as the signed-in user under RLS.
alter table public.businesses add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.enquiries add column if not exists reply_draft text;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- These helpers read memberships while membership policies themselves are being evaluated.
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

drop policy if exists "members can read own businesses" on public.businesses;
create policy "members and creators can read businesses" on public.businesses for select
  using (created_by = (select auth.uid()) or private.is_business_member(id));
create policy "signed-in users can create own businesses" on public.businesses for insert to authenticated
  with check (created_by = (select auth.uid()));

drop policy if exists "members can read memberships" on public.memberships;
create policy "members can read memberships" on public.memberships for select to authenticated
  using (private.is_business_member(business_id));
create policy "creator can add self as workspace owner" on public.memberships for insert to authenticated
  with check (
    user_id = (select auth.uid()) and role = 'owner'
    and exists (select 1 from public.businesses b where b.id = business_id and b.created_by = (select auth.uid()))
  );

drop policy if exists "owners can manage products" on public.products;
drop policy if exists "members can manage products" on public.products;
create policy "owners can manage products" on public.products for all to authenticated
  using (private.is_business_owner(business_id))
  with check (private.is_business_owner(business_id));
create policy "members can read products" on public.products for select to authenticated
  using (private.is_business_member(business_id));

drop policy if exists "owners can manage policies" on public.policies;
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
create policy "members can write activities" on public.activities for insert to authenticated
  with check (private.is_business_member(business_id));
create policy "members can create agent runs" on public.agent_runs for insert to authenticated
  with check (private.is_business_member(business_id));

drop function if exists public.is_business_member(uuid);
