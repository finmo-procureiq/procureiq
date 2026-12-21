-- 013: platform-owner console: clients, plans, manual billing. Server/service-role only. Additive; existing tables untouched.
create table if not exists public.platform_owners (
  user_id uuid primary key,
  created_at timestamptz not null default now()
);
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  price_monthly numeric(14,2) not null default 0,
  currency text not null default 'INR',
  max_entities int,            -- null = unlimited
  max_users int,               -- null = unlimited
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_name text,
  contact_email text,
  plan_id uuid references public.plans(id),
  custom_price numeric(14,2),  -- overrides the plan price when set
  status text not null default 'active' check (status in ('trial','active','suspended','closed')),
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly','yearly')),
  started_on date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists public.client_companies (
  client_id uuid not null references public.clients(id) on delete cascade,
  company_id uuid primary key,   -- an entity belongs to exactly one client
  created_at timestamptz not null default now()
);
create table if not exists public.client_invoices (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  invoice_no text not null,
  period_label text,
  amount numeric(14,2) not null check (amount >= 0),
  currency text not null default 'INR',
  issued_on date not null default current_date,
  due_on date not null,
  status text not null default 'issued' check (status in ('issued','paid','void')),
  paid_on date,
  paid_amount numeric(14,2),
  payment_ref text,
  notes text,
  created_at timestamptz not null default now(),
  unique (client_id, invoice_no)
);
alter table public.platform_owners enable row level security;
alter table public.plans enable row level security;
alter table public.clients enable row level security;
alter table public.client_companies enable row level security;
alter table public.client_invoices enable row level security;
revoke all on public.platform_owners, public.plans, public.clients, public.client_companies, public.client_invoices from anon, authenticated;

insert into public.plans (name, price_monthly, currency, max_entities, max_users) values
  ('Starter', 0, 'INR', 1, 5), ('Growth', 0, 'INR', 3, 15), ('Enterprise', 0, 'INR', null, null), ('Internal', 0, 'INR', null, null)
on conflict (name) do nothing;
