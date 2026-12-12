alter table public.enquiries
  alter column source set default 'manual',
  add column shared_at timestamptz,
  add column revision integer not null default 0;
alter table public.enquiry_lines
  alter column quantity drop not null,
  alter column resolution_state set default 'unknown',
  add column position integer not null default 0;
alter table public.quote_lines add column position integer not null default 0;
alter table public.quotes alter column subtotal type numeric(20,2);
alter table public.quote_lines alter column line_total type numeric(20,2);

revoke all on table public.businesses, public.memberships, public.products, public.policies,
  public.enquiries, public.enquiry_lines, public.quotes, public.quote_lines,
  public.follow_up_tasks, public.activities, public.agent_runs from public, anon, authenticated;
grant select on table public.businesses, public.memberships, public.products, public.policies,
  public.enquiries, public.enquiry_lines, public.quotes, public.quote_lines,
  public.follow_up_tasks, public.activities, public.agent_runs to authenticated;
grant insert, update on public.products to authenticated;
grant update on public.policies to authenticated;
revoke execute on function public.seed_demo_catalogue(uuid) from public, anon, authenticated;

create index enquiries_workspace_recent on public.enquiries (business_id, created_at desc, id);
create index enquiry_lines_parent on public.enquiry_lines (enquiry_id, position);
create index quote_lines_parent on public.quote_lines (quote_id, position);
create index follow_up_tasks_parent on public.follow_up_tasks (enquiry_id);
create index memberships_by_user on public.memberships (user_id, created_at);

create function private.create_workspace(workspace_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  workspace uuid;
  clean_name text := btrim(workspace_name);
begin
  if account is null then
    raise sqlstate '42501' using message = 'Sign in to create a workspace.';
  end if;
  if clean_name is null or char_length(clean_name) not between 2 and 120 then
    raise sqlstate 'PT400' using message = 'Use a workspace name between 2 and 120 characters.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(account::text, 0));
  select business_id into workspace from public.memberships
    where user_id = account order by created_at, business_id limit 1;
  if found then return workspace; end if;
  insert into public.businesses (name, created_by) values (clean_name, account)
    returning id into workspace;
  insert into public.memberships (business_id, user_id, role) values (workspace, account, 'owner');
  insert into public.policies (business_id) values (workspace);
  return workspace;
end;
$$;

create or replace function public.create_business_workspace(workspace_name text)
returns uuid language sql security invoker set search_path = '' as $$
  select private.create_workspace(workspace_name);
$$;
revoke all on function private.create_workspace(text) from public, anon;
grant execute on function private.create_workspace(text) to authenticated;

create function private.save_enquiry(
  workspace uuid, enquiry uuid, request_key uuid, expected_revision integer,
  retailer text, message text, requested_language text, suggestions jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  item public.enquiries%rowtype;
  catalogue_product public.products%rowtype;
  entry record;
  current_quote_id uuid;
  quote_subtotal numeric(20,2) := 0;
  all_resolved boolean := enquiry is not null;
  line_state text;
begin
  if account is null or not private.is_business_member(workspace) then
    raise sqlstate '42501' using message = 'Workspace access is required.';
  end if;
  if jsonb_typeof(suggestions) is distinct from 'array' then
    raise sqlstate 'PT400' using message = 'Provide an array of requested products.';
  end if;
  if jsonb_array_length(suggestions) > 30 or (enquiry is not null and jsonb_array_length(suggestions) = 0) then
    raise sqlstate 'PT400' using message = 'Review between 1 and 30 line items.';
  end if;

  if enquiry is null then
    if request_key is null or char_length(coalesce(btrim(retailer), '')) not between 1 and 120
      or char_length(coalesce(btrim(message), '')) not between 2 and 5000
      or char_length(coalesce(requested_language, '')) not between 1 and 40 then
      raise sqlstate 'PT400' using message = 'Enter a retailer and an enquiry.';
    end if;
    insert into public.enquiries (id, business_id, created_by, retailer_name, original_message, language, status)
      values (request_key, workspace, account, btrim(retailer), btrim(message), requested_language, 'needs_review')
      on conflict (id) do nothing returning * into item;
    if not found then
      select * into item from public.enquiries e
        where e.id = request_key and e.business_id = workspace and e.created_by = account
          and e.retailer_name = btrim(retailer) and e.original_message = btrim(message);
      if found then return item.id; end if;
      raise sqlstate 'PT409' using message = 'This request has already been used.';
    end if;
    insert into public.quotes (business_id, enquiry_id, currency)
      select workspace, item.id, currency from public.businesses where id = workspace returning id into current_quote_id;
  else
    select * into item from public.enquiries e where e.id = enquiry and e.business_id = workspace for update;
    if not found then raise sqlstate 'PT404' using message = 'Enquiry not found.'; end if;
    if item.status not in ('new', 'processing', 'needs_review', 'quote_ready') then
      raise sqlstate 'PT409' using message = 'An approved quote is locked.';
    end if;
    if item.revision is distinct from expected_revision then
      raise sqlstate 'PT409' using message = 'This enquiry changed. Reload it before making changes.';
    end if;
    insert into public.quotes (business_id, enquiry_id, currency)
      select workspace, item.id, currency from public.businesses where id = workspace
      on conflict (enquiry_id) do update set status = 'draft', subtotal = 0 returning id into current_quote_id;
    delete from public.enquiry_lines where enquiry_id = item.id;
    delete from public.quote_lines where quote_id = current_quote_id;
  end if;

  -- Stabilize catalogue facts while the quote is priced and saved.
  perform p.id from public.products p
    where p.business_id = workspace and p.id in (select (line->>'product_id')::uuid from jsonb_array_elements(suggestions) line)
    order by p.id for share;

  for entry in
    select x.*, row_number() over () as position
    from jsonb_to_recordset(suggestions) x(mention text, quantity integer, product_id uuid)
  loop
    if char_length(coalesce(btrim(entry.mention), '')) not between 1 and 200
      or (entry.quantity is not null and entry.quantity not between 1 and 100000) then
      raise sqlstate 'PT400' using message = 'Use a product name and a whole quantity from 1 to 100,000.';
    end if;
    select p.* into catalogue_product from public.products p
      where p.id = entry.product_id and p.business_id = workspace and p.active;
    if entry.product_id is not null and not found then
      raise sqlstate 'PT400' using message = 'Choose an active product from this workspace.';
    end if;
    line_state := 'matched';
    if catalogue_product.id is null or entry.quantity is null then
      line_state := 'unknown';
    elsif (select sum((line->>'quantity')::integer) from jsonb_array_elements(suggestions) line
      where line->>'product_id' = catalogue_product.id::text) > catalogue_product.stock_quantity then
      line_state := 'insufficient_stock';
    end if;

    insert into public.enquiry_lines (enquiry_id, raw_mention, quantity, requested_unit, product_id, resolution_state, position)
      values (item.id, btrim(entry.mention), entry.quantity, catalogue_product.unit, catalogue_product.id, line_state, entry.position);
    if line_state <> 'matched' then
      all_resolved := false;
    elsif enquiry is not null then
      insert into public.quote_lines
        (quote_id, product_id, product_name_snapshot, sku_snapshot, quantity, unit, unit_price_snapshot, line_total, position)
      values (current_quote_id, catalogue_product.id, catalogue_product.name, catalogue_product.sku, entry.quantity,
        catalogue_product.unit, catalogue_product.unit_price, catalogue_product.unit_price * entry.quantity, entry.position);
      quote_subtotal := quote_subtotal + catalogue_product.unit_price * entry.quantity;
    end if;
  end loop;

  if enquiry is not null then
    update public.quotes set subtotal = quote_subtotal,
      status = case when all_resolved then 'ready'::public.quote_status else 'draft'::public.quote_status end
      where id = current_quote_id;
    update public.enquiries set revision = revision + 1,
      status = case when all_resolved then 'quote_ready'::public.enquiry_status else 'needs_review'::public.enquiry_status end
      where id = item.id;
  end if;
  insert into public.activities (business_id, enquiry_id, actor, event_type, details)
    values (workspace, item.id, account::text,
      case when enquiry is null then 'enquiry_received' when all_resolved then 'quote_prepared' else 'review_saved' end,
      jsonb_build_object('label', case when enquiry is null then 'Retailer enquiry captured'
        when all_resolved then 'Quote prepared from the business catalogue' else 'Draft lines saved for review' end));
  return item.id;
end;
$$;

create function public.save_enquiry(
  workspace uuid, enquiry uuid, request_key uuid, expected_revision integer,
  retailer text, message text, requested_language text, suggestions jsonb
) returns uuid language sql security invoker set search_path = '' as $$
  select private.save_enquiry(workspace, enquiry, request_key, expected_revision, retailer, message, requested_language, suggestions);
$$;

create function private.transition_quote(workspace uuid, enquiry uuid, expected_revision integer, action text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  item public.enquiries%rowtype;
  quote public.quotes%rowtype;
  reminder_hours integer;
  event_label text;
begin
  if account is null or not private.is_business_member(workspace) then
    raise sqlstate '42501' using message = 'Workspace access is required.';
  end if;
  select * into item from public.enquiries e where e.id = enquiry and e.business_id = workspace for update;
  if not found then raise sqlstate 'PT404' using message = 'Enquiry not found.'; end if;

  if action = 'approve' and item.status = 'approved' then return; end if;
  if action = 'share' and item.shared_at is not null then return; end if;
  if action <> 'complete' and item.revision is distinct from expected_revision then
    raise sqlstate 'PT409' using message = 'This enquiry changed. Reload it before making changes.';
  end if;

  if action = 'approve' then
    select * into quote from public.quotes q where q.enquiry_id = enquiry and q.business_id = workspace and q.status = 'ready';
    if item.status <> 'quote_ready' or not found then
      raise sqlstate 'PT409' using message = 'Prepare the reviewed quote before approving it.';
    end if;
    perform p.id from public.products p join public.quote_lines l on l.product_id = p.id
      where l.quote_id = quote.id and p.business_id = workspace order by p.id for share of p;
    if not exists (select from public.quote_lines where quote_id = quote.id)
      or (select count(*) from public.enquiry_lines where enquiry_id = enquiry) <>
         (select count(*) from public.quote_lines where quote_id = quote.id)
      or exists (
        select 1 from public.quote_lines l left join public.products p on p.id = l.product_id and p.business_id = workspace
        where l.quote_id = quote.id and (p.id is null or not p.active or p.unit_price <> l.unit_price_snapshot
          or p.unit <> l.unit or p.sku is distinct from l.sku_snapshot or p.name <> l.product_name_snapshot
          or p.stock_quantity < (select sum(other.quantity) from public.quote_lines other
            where other.quote_id = quote.id and other.product_id = p.id))
      ) then
      raise sqlstate 'PT409' using message = 'The catalogue changed since this quote was prepared. Review prices and stock, then prepare it again.';
    end if;
    update public.quotes set status = 'approved', approved_by = account, approved_at = now() where id = quote.id;
    update public.enquiries set status = 'approved', revision = revision + 1 where id = enquiry;
    event_label := 'Quote approved';
  elsif action = 'share' then
    if item.status <> 'approved' then
      raise sqlstate 'PT409' using message = 'Approve the quote before recording sharing.';
    end if;
    select p.follow_up_hours into reminder_hours from public.policies p where p.business_id = workspace;
    update public.enquiries set shared_at = now(), revision = revision + 1 where id = enquiry;
    update public.follow_up_tasks set due_at = now() + make_interval(hours => coalesce(reminder_hours, 24)),
      status = 'open', assigned_to = account where enquiry_id = enquiry and business_id = workspace;
    if not found then
      insert into public.follow_up_tasks (business_id, enquiry_id, due_at, assigned_to)
        values (workspace, enquiry, now() + make_interval(hours => coalesce(reminder_hours, 24)), account);
    end if;
    event_label := 'Operator confirmed that the quote was shared';
  elsif action = 'complete' then
    if item.shared_at is null then raise sqlstate 'PT409' using message = 'Record sharing before completing a follow-up.'; end if;
    update public.follow_up_tasks set status = 'done' where enquiry_id = enquiry and business_id = workspace and status = 'open';
    if not found then return; end if;
    event_label := 'Follow-up completed';
  else
    raise sqlstate 'PT400' using message = 'Unknown quote action.';
  end if;
  insert into public.activities (business_id, enquiry_id, actor, event_type, details)
    values (workspace, enquiry, account::text, action, jsonb_build_object('label', event_label));
end;
$$;

create function public.transition_quote(workspace uuid, enquiry uuid, expected_revision integer, action text)
returns void language sql security invoker set search_path = '' as $$
  select private.transition_quote(workspace, enquiry, expected_revision, action);
$$;

revoke all on function private.save_enquiry(uuid, uuid, uuid, integer, text, text, text, jsonb),
  public.save_enquiry(uuid, uuid, uuid, integer, text, text, text, jsonb),
  private.transition_quote(uuid, uuid, integer, text), public.transition_quote(uuid, uuid, integer, text)
  from public, anon;
grant execute on function private.save_enquiry(uuid, uuid, uuid, integer, text, text, text, jsonb),
  public.save_enquiry(uuid, uuid, uuid, integer, text, text, text, jsonb),
  private.transition_quote(uuid, uuid, integer, text), public.transition_quote(uuid, uuid, integer, text)
  to authenticated;
