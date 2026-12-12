create table private.quote_links (
  quote_id uuid primary key references public.quotes (id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null default now() + interval '14 days',
  revoked_at timestamptz,
  response text check (response in ('accepted', 'declined')),
  responded_at timestamptz
);
alter table private.quote_links enable row level security;
revoke all on private.quote_links from public, anon, authenticated;

create function private.quote_link_info(workspace uuid, enquiry uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('token', l.token, 'expiresAt', l.expires_at, 'revokedAt', l.revoked_at,
    'response', l.response, 'respondedAt', l.responded_at)
  from private.quote_links l join public.quotes q on q.id = l.quote_id
  where auth.uid() is not null and private.is_business_member(workspace)
    and q.business_id = workspace and q.enquiry_id = enquiry and q.status = 'approved';
$$;

create function private.manage_quote_link(workspace uuid, enquiry uuid, action text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  approved_quote uuid;
  link private.quote_links%rowtype;
  activity_label text;
begin
  if account is null or not private.is_business_member(workspace) then
    raise sqlstate '42501' using message = 'Workspace access is required.';
  end if;
  select q.id into approved_quote from public.quotes q
  where q.business_id = workspace and q.enquiry_id = enquiry and q.status = 'approved' for update;
  if not found then raise sqlstate 'PT404' using message = 'Approved quote not found.'; end if;
  select * into link from private.quote_links where quote_id = approved_quote for update;

  if action = 'publish' then
    if link.revoked_at is null and link.expires_at > now() then
      return private.quote_link_info(workspace, enquiry);
    end if;
    if link.response is not null then
      raise sqlstate 'PT409' using message = 'The retailer has already responded to this quote.';
    end if;
    insert into private.quote_links (quote_id) values (approved_quote)
      on conflict (quote_id) do update set token = gen_random_uuid(), expires_at = now() + interval '14 days', revoked_at = null;
    activity_label := 'Customer quote link created';
  elsif action = 'revoke' then
    update private.quote_links set revoked_at = now() where quote_id = approved_quote and revoked_at is null;
    if not found then return private.quote_link_info(workspace, enquiry); end if;
    activity_label := 'Customer quote link revoked';
  else
    raise sqlstate 'PT400' using message = 'Unknown link action.';
  end if;

  insert into public.activities (business_id, enquiry_id, actor, event_type, details)
    values (workspace, enquiry, account::text, action, jsonb_build_object('label', activity_label));
  return private.quote_link_info(workspace, enquiry);
end;
$$;

create function private.customer_quote(access_token uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'reference', 'QF-' || upper(left(e.id::text, 8)),
    'business', b.name, 'retailer', e.retailer_name, 'currency', q.currency,
    'subtotal', q.subtotal, 'issuedAt', q.approved_at, 'expiresAt', l.expires_at,
    'response', l.response, 'respondedAt', l.responded_at,
    'lines', (select jsonb_agg(jsonb_build_object('position', item.position, 'sku', item.sku_snapshot,
      'name', item.product_name_snapshot, 'quantity', item.quantity, 'unit', item.unit,
      'price', item.unit_price_snapshot, 'amount', item.line_total) order by item.position, item.id)
      from public.quote_lines item where item.quote_id = q.id)
  )
  from private.quote_links l
  join public.quotes q on q.id = l.quote_id
  join public.enquiries e on e.id = q.enquiry_id and e.business_id = q.business_id
  join public.businesses b on b.id = q.business_id
  where l.token = access_token and l.revoked_at is null and l.expires_at > now() and q.status = 'approved';
$$;

create function private.respond_to_quote(access_token uuid, choice text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  link private.quote_links%rowtype;
  approved_quote public.quotes%rowtype;
begin
  if choice is null or choice not in ('accepted', 'declined') then
    raise sqlstate 'PT400' using message = 'Choose accept or decline.';
  end if;
  select l.* into link from private.quote_links l where l.token = access_token
    and l.revoked_at is null and l.expires_at > now() for update;
  if not found then raise sqlstate 'PT404' using message = 'This quote link is unavailable.'; end if;
  select q.* into approved_quote from public.quotes q where q.id = link.quote_id and q.status = 'approved';
  if not found then raise sqlstate 'PT404' using message = 'This quote link is unavailable.'; end if;
  if link.response = choice then return choice; end if;
  if link.response is not null then raise sqlstate 'PT409' using message = 'A response is already recorded.'; end if;

  update private.quote_links set response = choice, responded_at = now() where quote_id = link.quote_id;
  insert into public.activities (business_id, enquiry_id, actor, event_type, details)
    values (approved_quote.business_id, approved_quote.enquiry_id, 'customer_quote_link', 'customer_response',
      jsonb_build_object('label', case when choice = 'accepted' then 'Retailer accepted the quote' else 'Retailer declined the quote' end));
  return choice;
end;
$$;

create function public.quote_link_info(workspace uuid, enquiry uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.quote_link_info(workspace, enquiry);
$$;
create function public.manage_quote_link(workspace uuid, enquiry uuid, action text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.manage_quote_link(workspace, enquiry, action);
$$;
create function public.customer_quote(access_token uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.customer_quote(access_token);
$$;
create function public.respond_to_quote(access_token uuid, choice text)
returns text language sql security invoker set search_path = '' as $$
  select private.respond_to_quote(access_token, choice);
$$;

revoke all on function private.quote_link_info(uuid, uuid), private.manage_quote_link(uuid, uuid, text),
  public.quote_link_info(uuid, uuid), public.manage_quote_link(uuid, uuid, text),
  private.customer_quote(uuid), private.respond_to_quote(uuid, text),
  public.customer_quote(uuid), public.respond_to_quote(uuid, text) from public, anon, authenticated;
grant execute on function private.quote_link_info(uuid, uuid), private.manage_quote_link(uuid, uuid, text),
  public.quote_link_info(uuid, uuid), public.manage_quote_link(uuid, uuid, text) to authenticated;
-- Only the capability-token entry points are callable by anonymous visitors.
grant usage on schema private to anon;
grant execute on function private.customer_quote(uuid), private.respond_to_quote(uuid, text),
  public.customer_quote(uuid), public.respond_to_quote(uuid, text) to anon, authenticated;
