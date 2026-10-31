-- Demo fixture. Replace the generated business id when applying to a real project.
insert into public.businesses (id, name, currency, timezone)
values ('00000000-0000-4000-8000-000000000001', 'Suryan Electrical Supply', 'INR', 'Asia/Kolkata')
on conflict (id) do nothing;

insert into public.policies (business_id, manager_approval_discount_percent, follow_up_hours, default_terms)
values ('00000000-0000-4000-8000-000000000001', 0, 24, 'Prices valid for 7 days. Delivery timing to be confirmed.')
on conflict (business_id) do nothing;

insert into public.products (business_id, sku, name, aliases, unit, unit_price, stock_quantity)
values
  ('00000000-0000-4000-8000-000000000001', 'LGT-009', 'LED Bulb 9W', array['led bulb','led bulbs','9w bulb','bulb'], 'piece', 85, 120),
  ('00000000-0000-4000-8000-000000000001', 'FAN-1200', 'Ceiling Fan 1200mm', array['ceiling fan','ceiling fans','fan','1200mm fan'], 'piece', 2850, 24),
  ('00000000-0000-4000-8000-000000000001', 'SWB-008', 'Modular Switchboard 8M', array['switchboard','switch boards','8 module board','modular board'], 'piece', 310, 80),
  ('00000000-0000-4000-8000-000000000001', 'WIRE-090', 'Copper Wire 1.5 sq mm (90m)', array['copper wire','wire 1.5','1.5 sq mm wire','wire roll'], 'roll', 1740, 16),
  ('00000000-0000-4000-8000-000000000001', 'MCB-032', 'MCB 32A Single Pole', array['mcb','32 amp mcb','single pole breaker'], 'piece', 185, 42),
  ('00000000-0000-4000-8000-000000000001', 'LGT-T20', 'LED Batten 20W', array['led batten','tube light','batten light'], 'piece', 240, 55)
on conflict (business_id, sku) do nothing;
