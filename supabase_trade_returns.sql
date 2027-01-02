-- 商品にトラブルがあったときの「返品して交換をキャンセルする」仕組み
-- Supabase の SQL Editor で実行してください
--
-- 流れ：
--   requested（申告ずみ・相手の返事まち） → agreed（同意・返品の送料の支払いまち）
--   → paid（QRコードを表示・返送中） → completed（返品が終わり、取引をキャンセル）
--   相手が同意しないときは disputed（運営者が確認）。取り下げると withdrawn。

create table if not exists public.trade_returns (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null unique references public.trade_offers(id) on delete cascade,
  claimant_id uuid not null references auth.users(id) on delete cascade,   -- トラブルを申告した人
  defendant_id uuid not null references auth.users(id) on delete cascade,  -- 問題があった商品を送った人（返品の送料を払う）
  reason text not null check (char_length(reason) between 1 and 1000),
  status text not null default 'requested',
  total_fee integer,
  payment_intents jsonb not null default '[]'::jsonb,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.return_shipments (
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references public.trade_returns(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  size text not null,
  shipping_fee integer not null,
  status text not null default 'awaiting_payment', -- awaiting_payment / qr_issued / shipped / received
  qr_payload text,
  shipped_at timestamptz,
  received_at timestamptz,
  created_at timestamptz not null default now(),
  unique (return_id, sender_id)
);

-- 読み書きは、すべてサーバー側（管理用の権限）から行う。画面から直接は、触れない
alter table public.trade_returns enable row level security;
alter table public.return_shipments enable row level security;

-- 返品の手続き中は、「受け取りました」を押せないようにする
create or replace function mark_received(offer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offerer_id uuid;
  v_requester_owner_id uuid;
  v_requesting_item_id uuid;
  v_offerer_received boolean;
  v_requester_received boolean;
begin
  select o.offerer_id, o.requesting_item_id, o.offerer_received, o.requester_received
  into v_offerer_id, v_requesting_item_id, v_offerer_received, v_requester_received
  from trade_offers o
  where o.id = offer_id and o.status = 'accepted';

  if v_offerer_id is null then
    raise exception 'offer not found or not in accepted status';
  end if;

  if exists (
    select 1 from trade_returns r
    where r.offer_id = mark_received.offer_id
      and r.status in ('requested', 'disputed', 'agreed', 'paid')
  ) then
    raise exception 'return in progress';
  end if;

  select owner_id into v_requester_owner_id
  from items where id = v_requesting_item_id;

  if auth.uid() = v_offerer_id then
    update trade_offers set offerer_received = true where id = offer_id;
    v_offerer_received := true;
  elsif auth.uid() = v_requester_owner_id then
    update trade_offers set requester_received = true where id = offer_id;
    v_requester_received := true;
  else
    raise exception 'not authorized';
  end if;

  if v_offerer_received and v_requester_received then
    update trade_offers set status = 'completed' where id = offer_id;
  end if;
end;
$$;

grant execute on function mark_received(uuid) to authenticated;

-- 【運営者用】相手が同意しなかった申告（disputed）を、確認するとき：
--   select * from trade_returns where status = 'disputed';
-- 判断したあとの扱い（いまは手作業です）：
--   ・返品を認めない → 当事者に、取り下げてもらうか、お問い合わせで連絡して、取引を続けてもらう
--   ・返品を認める   → 当事者に、お問い合わせで連絡して、別の方法（取引のキャンセルと返金）を相談する
