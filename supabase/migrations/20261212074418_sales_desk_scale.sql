-- Generated fields keep each catalogue search and enquiry search indexed.
create function private.catalogue_term(value text)
returns text language sql immutable strict set search_path = '' as $$
  select btrim(regexp_replace(lower(normalize(value, NFKC)), '[[:space:][:punct:]]+', ' ', 'g'));
$$;

create function private.catalogue_terms(sku text, name text, aliases text[])
returns text[] language sql immutable strict set search_path = '' as $$
  select array_agg(distinct private.catalogue_term(term))
  from unnest(array[sku, name] || aliases) as term;
$$;

create function private.catalogue_search_text(sku text, name text, aliases text[])
returns text language sql immutable strict set search_path = '' as $$
  select sku || ' ' || name || ' ' || array_to_string(aliases, ' ');
$$;

revoke all on function private.catalogue_term(text), private.catalogue_terms(text, text, text[]),
  private.catalogue_search_text(text, text, text[]) from public, anon;
grant execute on function private.catalogue_term(text), private.catalogue_terms(text, text, text[]),
  private.catalogue_search_text(text, text, text[]) to authenticated, service_role;

alter table public.products
  add column search_text text generated always as (private.catalogue_search_text(sku, name, aliases)) stored,
  add column search_terms text[] generated always as (private.catalogue_terms(sku, name, aliases)) stored;
alter table public.enquiries add column search_text text generated always as
  ('QF-' || left(id::text, 8) || ' ' || retailer_name || ' ' || original_message) stored;

create index products_search_trgm on public.products using gin (search_text extensions.gin_trgm_ops);
create index products_active_search_terms on public.products using gin (search_terms) where active;
create index products_workspace_listing on public.products (business_id, active, name, id);
create index enquiries_search_trgm on public.enquiries using gin (search_text extensions.gin_trgm_ops);
create index follow_ups_workspace_status_due on public.follow_up_tasks (business_id, status, due_at, id);

-- Two hits preserve ambiguity. An exact SKU takes priority over a name or alias.
create function public.catalogue_candidates(workspace uuid, mentions text[])
returns setof public.products language sql stable security invoker set search_path = '' as $$
  select p.* from public.products p
  join (
    select distinct candidate.id
    from unnest(mentions[1:60]) as mention
    cross join lateral (
      select product.id from public.products product
      where product.business_id = workspace and product.active
        and product.search_terms @> array[private.catalogue_term(mention)]
      order by (private.catalogue_term(product.sku) = private.catalogue_term(mention)) desc, product.id
      limit 2
    ) candidate
  ) matches on matches.id = p.id;
$$;

create function public.sales_desk_summary(workspace uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'hasCatalogue', exists(select from public.products where business_id = workspace and active),
    'review', (select count(*) from public.enquiries where business_id = workspace and status in ('new', 'processing', 'needs_review')),
    'ready', (select count(*) from public.enquiries where business_id = workspace and status = 'quote_ready'),
    'toShare', (select count(*) from public.enquiries where business_id = workspace and status in ('approved', 'follow_up_due') and shared_at is null),
    'due', (
      select count(*) from public.follow_up_tasks task
      join public.enquiries e on e.id = task.enquiry_id and e.business_id = task.business_id
      where task.business_id = workspace and task.status = 'open' and task.due_at <= now() and e.shared_at is not null
    )
  );
$$;

create function private.reschedule_follow_up(workspace uuid, enquiry uuid, previous_due timestamptz, workspace_due timestamp)
returns void language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  next_due timestamptz;
  task_id uuid;
begin
  if account is null or not private.is_business_member(workspace) then
    raise sqlstate '42501' using message = 'Workspace access is required.';
  end if;
  perform 1 from public.enquiries e where e.business_id = workspace and e.id = enquiry and e.shared_at is not null for update;
  if not found then raise sqlstate 'PT404' using message = 'Shared enquiry not found.'; end if;

  select workspace_due at time zone b.timezone into next_due from public.businesses b where b.id = workspace;
  if next_due is null or next_due <= now() or next_due > now() + interval '1 year' then
    raise sqlstate 'PT400' using message = 'Choose a future follow-up time within the next year.';
  end if;

  select task.id into task_id from public.follow_up_tasks task
  where task.business_id = workspace and task.enquiry_id = enquiry and task.status = 'open'
  order by task.created_at desc, task.id limit 1;
  update public.follow_up_tasks
    set due_at = next_due
    where id = task_id and due_at = previous_due;
  if not found then
    raise sqlstate 'PT409' using message = 'This follow-up changed. Refresh the page before rescheduling it.';
  end if;
  insert into public.activities (business_id, enquiry_id, actor, event_type, details)
    values (workspace, enquiry, account::text, 'reschedule', jsonb_build_object('label', 'Follow-up rescheduled', 'due_at', next_due));
end;
$$;

create function public.reschedule_follow_up(workspace uuid, enquiry uuid, previous_due timestamptz, workspace_due timestamp)
returns void language sql security invoker set search_path = '' as $$
  select private.reschedule_follow_up(workspace, enquiry, previous_due, workspace_due);
$$;

revoke all on function public.catalogue_candidates(uuid, text[]), public.sales_desk_summary(uuid),
  private.reschedule_follow_up(uuid, uuid, timestamptz, timestamp),
  public.reschedule_follow_up(uuid, uuid, timestamptz, timestamp) from public, anon;
grant execute on function public.catalogue_candidates(uuid, text[]), public.sales_desk_summary(uuid),
  private.reschedule_follow_up(uuid, uuid, timestamptz, timestamp),
  public.reschedule_follow_up(uuid, uuid, timestamptz, timestamp) to authenticated;
