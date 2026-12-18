-- 取引が成立したとき、同じ商品に届いていた他の未回答オファーを自動で取り下げる
-- （supabase_both_accept.sql を実行したあとに実行してください）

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
  v_other record;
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

  if v_offerer_accepted and v_requester_accepted then
    update trade_offers set status = 'accepted' where id = offer_id;
    update items
    set status = 'traded'
    where id in (v_offer.offering_item_id, v_offer.requesting_item_id);

    -- この2つの商品が関わる、ほかの未回答オファーを取り下げる
    for v_other in
      select id from trade_offers
      where id <> offer_id
        and status = 'pending'
        and (
          offering_item_id in (v_offer.offering_item_id, v_offer.requesting_item_id)
          or requesting_item_id in (v_offer.offering_item_id, v_offer.requesting_item_id)
        )
    loop
      update trade_offers set status = 'cancelled' where id = v_other.id;
      insert into messages (offer_id, sender_id, content)
      values (v_other.id, null, '他の方との取引が成立したため、このオファーは自動的に取り下げられました。');
    end loop;

    return true;
  end if;

  return false;
end;
$$;

grant execute on function accept_trade_offer(uuid) to authenticated;
