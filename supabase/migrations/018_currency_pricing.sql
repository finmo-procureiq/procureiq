-- 018: bill each client in its own currency. A plan has one price row per currency; a client has a billing currency.
alter table public.clients add column if not exists currency text not null default 'INR';
create table if not exists public.plan_prices (
  plan_id uuid not null references public.plans(id) on delete cascade,
  currency text not null,
  price_monthly numeric(14,2) not null default 0,
  extra_user_price numeric(14,2) not null default 0,
  extra_entity_price numeric(14,2) not null default 0,
  primary key (plan_id, currency)
);
alter table public.plan_prices enable row level security;
revoke all on public.plan_prices from anon, authenticated;
-- existing prices become the INR row
insert into public.plan_prices (plan_id, currency, price_monthly, extra_user_price, extra_entity_price)
  select id, coalesce(currency,'INR'), price_monthly, coalesce(extra_user_price,0), coalesce(extra_entity_price,0) from public.plans
  on conflict do nothing;
-- placeholder prices for other currencies (editable in the owner console)
insert into public.plan_prices (plan_id, currency, price_monthly, extra_user_price, extra_entity_price)
  select p.id, v.cur, v.price, v.eu, v.ee from public.plans p
  join (values
    ('Starter','SGD',79,8,49),('Growth','SGD',239,7,49),('Enterprise','SGD',649,6,49),
    ('Starter','AUD',89,9,55),('Growth','AUD',269,8,55),('Enterprise','AUD',729,7,55),
    ('Starter','USD',59,6,35),('Growth','USD',179,5,35),('Enterprise','USD',479,5,35)
  ) as v(pname,cur,price,eu,ee) on v.pname = p.name
  on conflict do nothing;
