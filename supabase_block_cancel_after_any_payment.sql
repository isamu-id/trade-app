-- 決済が始まった取引は、×ボタン（dismiss_trade_offer）で取り消せないようにする
-- （supabase_cancel_notice.sql を実行したあとに実行してください）
-- dismiss_trade_offer を、決済が始まった取引中の取引では、エラーにする形に置き換えます

create or replace function dismiss_trade_offer(p_offer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offer trade_offers%rowtype;
  v_requester_owner_id uuid;
  v_item_title text;
  v_is_offerer boolean;
  v_partner_id uuid;
begin
  select * into v_offer from trade_offers where id = p_offer_id;
  if not found then
    raise exception 'offer not found';
  end if;

  select owner_id, title
  into v_requester_owner_id, v_item_title
  from items where id = v_offer.requesting_item_id;

  -- 呼び出したユーザーが、このオファーの関係者であることを確認
  if auth.uid() = v_offer.offerer_id then
    v_is_offerer := true;
    v_partner_id := v_requester_owner_id;
  elsif auth.uid() = v_requester_owner_id then
    v_is_offerer := false;
    v_partner_id := v_offer.offerer_id;
  else
    raise exception 'not authorized';
  end if;

  if v_offer.status = 'pending' then
    if v_is_offerer then
      update trade_offers set status = 'cancelled' where id = p_offer_id;
    else
      update trade_offers set status = 'rejected' where id = p_offer_id;
    end if;

  elsif v_offer.status = 'accepted' then
    -- 決済が始まっている取引は、この関数では取り消せない（返金が必要なため、取引の画面の「取引をやめる」を使う）
    if (select count(*) from shipments
        where offer_id = p_offer_id and payment_status = 'paid') >= 1 then
      raise exception 'trade cannot be cancelled after payment';
    end if;

    update trade_offers set status = 'cancelled' where id = p_offer_id;

    update items
    set status = 'available'
    where id in (v_offer.offering_item_id, v_offer.requesting_item_id)
      and status = 'traded';

    insert into messages (offer_id, sender_id, content)
    values (p_offer_id, null, '取引が終了されました。');

    insert into notifications (user_id, title, body, offer_id)
    values (
      v_partner_id,
      '取引中の商品がキャンセルされました',
      '取引中の商品がキャンセルされました。「' || v_item_title || '」の取引が、相手によってキャンセルされました。',
      p_offer_id
    );
  end if;

  if v_is_offerer then
    update trade_offers set offerer_hidden = true where id = p_offer_id;
  else
    update trade_offers set requester_hidden = true where id = p_offer_id;
  end if;
end;
$$;

grant execute on function dismiss_trade_offer(uuid) to authenticated;
