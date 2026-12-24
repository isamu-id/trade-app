-- 匿名配送（住所の登録・送料の決済・QRコード）用の表
-- Supabase の SQL Editor で実行してください

-- ① 発送先の住所（自分の分だけ、自分で見たり書き換えたりできる）
create table if not exists public.shipping_addresses (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  postal_code text not null,
  address text not null,
  phone text not null,
  updated_at timestamptz not null default now()
);

alter table public.shipping_addresses enable row level security;

drop policy if exists "shipping_addresses_select_own" on public.shipping_addresses;
create policy "shipping_addresses_select_own" on public.shipping_addresses
  for select using (auth.uid() = user_id);

drop policy if exists "shipping_addresses_insert_own" on public.shipping_addresses;
create policy "shipping_addresses_insert_own" on public.shipping_addresses
  for insert with check (auth.uid() = user_id);

drop policy if exists "shipping_addresses_update_own" on public.shipping_addresses;
create policy "shipping_addresses_update_own" on public.shipping_addresses
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ② 匿名配送の1件ごとの記録（1つの取引に、送る人ごとに1件）
create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.trade_offers(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  size text not null,
  shipping_fee integer not null,
  service_fee integer not null,
  total integer not null,
  payment_status text not null default 'unpaid',   -- unpaid / paid / refunded
  stripe_session_id text,
  paid_at timestamptz,
  status text not null default 'awaiting_payment', -- awaiting_payment / qr_issued / shipped / expired
  qr_payload text,
  qr_issued_at timestamptz,
  created_at timestamptz not null default now(),
  unique (offer_id, sender_id)
);

alter table public.shipments enable row level security;

-- 自分が送る荷物の記録だけ、自分で見られる（書き込みはサーバーだけが行う）
drop policy if exists "shipments_select_sender" on public.shipments;
create policy "shipments_select_sender" on public.shipments
  for select using (auth.uid() = sender_id);
