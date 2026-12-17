-- 取引の成立を「受けた側」と「申請した側」の両方の承諾にする
-- どちらが先に承諾してもよく、両方が承諾した時に取引が成立する

alter table public.trade_offers
  add column if not exists offerer_accepted boolean not null default false,
  add column if not exists requester_accepted boolean not null default false;

-- 戻り値を boolean に変更するため、一度削除して作り直す
drop function if exists accept_trade_offer(uuid);

create or replace function accept_trade_offer(offer_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offer trade_offers%rowtype;
  v_requesting_owner_id uuid;
  v_offerer_accepted boolean;
  v_requester_accepted boolean;
begin
  select * into v_offer from trade_offers where id = offer_id;
  if not found then
    raise exception 'offer not found';
  end if;

  if v_offer.status <> 'pending' then
    raise exception 'offer is not pending';
  end if;

  select owner_id into v_requesting_owner_id
  from items where id = v_offer.requesting_item_id;

  v_offerer_accepted := v_offer.offerer_accepted;
  v_requester_accepted := v_offer.requester_accepted;

  if auth.uid() = v_offer.offerer_id then
    update trade_offers set offerer_accepted = true where id = offer_id;
    v_offerer_accepted := true;
  elsif auth.uid() = v_requesting_owner_id then
    update trade_offers set requester_accepted = true where id = offer_id;
    v_requester_accepted := true;
  else
    raise exception 'not authorized to accept this offer';
  end if;

  -- 両方が承諾したら取引成立
  if v_offerer_accepted and v_requester_accepted then
    update trade_offers set status = 'accepted' where id = offer_id;
    update items
    set status = 'traded'
    where id in (v_offer.offering_item_id, v_offer.requesting_item_id);
    return true;
  end if;

  return false;
end;
$$;

grant execute on function accept_trade_offer(uuid) to authenticated;
