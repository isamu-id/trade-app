-- オファー一覧のカードの「×（削除）」ボタン用
-- ・自分の一覧からだけ非表示にする（相手の画面・評価・取引履歴は残る）
-- ・取引中のカードは、取引を終了（キャンセル）して商品を出品中に戻す
-- ・承諾待ちのカードは、送った側はキャンセル、受けた側は拒否

alter table public.trade_offers
  add column if not exists offerer_hidden boolean not null default false,
  add column if not exists requester_hidden boolean not null default false;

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
    -- 承諾待ち: 送った側はキャンセル、受けた側は拒否
    -- （相手への通知は、既存のトリガーが送る）
    if v_is_offerer then
      update trade_offers set status = 'cancelled' where id = p_offer_id;
    else
      update trade_offers set status = 'rejected' where id = p_offer_id;
    end if;

  elsif v_offer.status = 'accepted' then
    -- 取引中: 取引を終了し、2つの商品を出品中に戻す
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
      '取引が終了されました',
      '「' || v_item_title || '」の取引が、相手によって終了されました。',
      p_offer_id
    );
  end if;
  -- completed / cancelled / rejected は、状態を変えずに非表示にするだけ

  -- 自分の一覧からだけ非表示にする
  if v_is_offerer then
    update trade_offers set offerer_hidden = true where id = p_offer_id;
  else
    update trade_offers set requester_hidden = true where id = p_offer_id;
  end if;
end;
$$;

grant execute on function dismiss_trade_offer(uuid) to authenticated;
