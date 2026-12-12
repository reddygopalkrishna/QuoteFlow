alter table public.enquiries
  add column customer_response text check (customer_response in ('accepted', 'declined')),
  add column parent_enquiry_id uuid references public.enquiries (id) on delete set null;

update public.enquiries e set customer_response = l.response
from private.quote_links l join public.quotes q on q.id = l.quote_id
where e.id = q.enquiry_id and e.business_id = q.business_id and l.response is not null;

create index enquiry_workspace_response on public.enquiries (business_id, customer_response, created_at desc)
  where customer_response is not null;

create function private.sync_customer_response()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.enquiries e set customer_response = new.response
  from public.quotes q where q.id = new.quote_id and e.id = q.enquiry_id and e.business_id = q.business_id;
  return new;
end;
$$;
revoke all on function private.sync_customer_response() from public, anon, authenticated;
create trigger sync_customer_response after update of response on private.quote_links
  for each row when (new.response is distinct from old.response) execute function private.sync_customer_response();

create function private.revise_quote(workspace uuid, source_id uuid, request_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  source public.enquiries%rowtype;
  source_quote uuid;
  prior_response text;
  revised_id uuid;
  suggestions jsonb;
begin
  if account is null or not private.is_business_member(workspace) then
    raise sqlstate '42501' using message = 'Workspace access is required.';
  end if;
  select * into source from public.enquiries e where e.id = source_id and e.business_id = workspace and e.status = 'approved';
  if not found then raise sqlstate 'PT404' using message = 'Approved enquiry not found.'; end if;
  select id into source_quote from public.quotes
    where enquiry_id = source.id and business_id = workspace and status = 'approved' for update;
  if not found then raise sqlstate 'PT404' using message = 'Approved quote not found.'; end if;

  select response into prior_response from private.quote_links where quote_id = source_quote for update;
  if prior_response = 'accepted' then
    raise sqlstate 'PT409' using message = 'This quote has already been accepted.';
  end if;
  select e.id into revised_id from public.enquiries e
    where e.id = request_key and e.business_id = workspace and e.created_by = account and e.parent_enquiry_id = source.id;
  if found then return revised_id; end if;
  if exists (select from public.enquiries where id = request_key) then
    raise sqlstate 'PT409' using message = 'This revision request has already been used.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('mention', line.raw_mention, 'quantity', line.quantity, 'product_id', product.id)
      order by line.position, line.id), '[]'::jsonb)
    into suggestions from (
      select e.* from public.enquiry_lines e where e.enquiry_id = source.id order by e.position, e.id limit 30
    ) line
    left join public.products product on product.id = line.product_id and product.business_id = workspace and product.active;
  revised_id := private.save_enquiry(workspace, null, request_key, null,
    source.retailer_name, source.original_message, source.language, suggestions);
  update public.enquiries set parent_enquiry_id = source.id where id = revised_id;

  update private.quote_links set revoked_at = now() where quote_id = source_quote and revoked_at is null;
  insert into public.activities (business_id, enquiry_id, actor, event_type, details) values
    (workspace, source.id, account::text, 'revision_created', jsonb_build_object('label', 'A revised quotation was started')),
    (workspace, revised_id, account::text, 'revision_from_quote', jsonb_build_object('label', 'Draft created from the previous approved quotation'));
  return revised_id;
end;
$$;

create function public.revise_quote(workspace uuid, source_id uuid, request_key uuid)
returns uuid language sql security invoker set search_path = '' as $$
  select private.revise_quote(workspace, source_id, request_key);
$$;
revoke all on function private.revise_quote(uuid, uuid, uuid), public.revise_quote(uuid, uuid, uuid) from public, anon;
grant execute on function private.revise_quote(uuid, uuid, uuid), public.revise_quote(uuid, uuid, uuid) to authenticated;
