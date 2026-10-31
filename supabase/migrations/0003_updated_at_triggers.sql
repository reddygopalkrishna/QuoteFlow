-- Migration 0003: Auto-update triggers for updated_at columns
-- Apply in Supabase SQL Editor after 0001 and 0002.

-- Generic trigger function
create or replace function public.set_updated_at()
returns trigger language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Attach to every table that has an updated_at column
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

create trigger trg_policies_updated_at
  before update on public.policies
  for each row execute function public.set_updated_at();

create trigger trg_enquiries_updated_at
  before update on public.enquiries
  for each row execute function public.set_updated_at();

create trigger trg_quotes_updated_at
  before update on public.quotes
  for each row execute function public.set_updated_at();

