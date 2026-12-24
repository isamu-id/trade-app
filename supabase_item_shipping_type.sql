-- 出品の「配送形式」（匿名配送のみ / 一般配送のみ / どちらでもOK）
-- Supabase の SQL Editor で実行してください

alter table public.items
  add column if not exists shipping_type text not null default 'both';

alter table public.items
  drop constraint if exists items_shipping_type_check;
alter table public.items
  add constraint items_shipping_type_check
  check (shipping_type in ('anonymous', 'standard', 'both'));

-- 配送形式が合わない商品どうしのオファーを、サーバー側でも止める
create or replace function public.check_offer_shipping_compat()
returns trigger
language plpgsql
as $$
declare
  a text;
  b text;
begin
  select shipping_type into a from public.items where id = new.offering_item_id;
  select shipping_type into b from public.items where id = new.requesting_item_id;
  if (a = 'anonymous' and b = 'standard') or (a = 'standard' and b = 'anonymous') then
    raise exception 'shipping type mismatch';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_check_offer_shipping_compat on public.trade_offers;
create trigger trg_check_offer_shipping_compat
  before insert on public.trade_offers
  for each row execute function public.check_offer_shipping_compat();
