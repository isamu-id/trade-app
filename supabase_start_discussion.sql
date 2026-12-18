-- 「取引をはじめる」: 受けた側が押すと、チャットが開いて話し合えるようになる
-- 承諾（取引の成立）は、そのあとに取引画面から行う
-- （supabase_both_accept.sql などを実行したあとに実行してください）

alter table public.trade_offers
  add column if not exists discussion_started boolean not null default false;

create or replace function start_trade_discussion(p_offer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offer trade_offers%rowtype;
  v_owner_id uuid;
  v_item_title text;
begin
  select * into v_offer from trade_offers where id = p_offer_id;
  if not found then
    raise exception 'offer not found';
  end if;

  select owner_id, title into v_owner_id, v_item_title
  from items where id = v_offer.requesting_item_id;

  -- 受けた側（要求された商品の持ち主）だけが押せる
  if auth.uid() is distinct from v_owner_id then
    raise exception 'not authorized';
  end if;

  if v_offer.status <> 'pending' then
    raise exception 'offer is not pending';
  end if;

  -- すでに始まっているときは何もしない
  if v_offer.discussion_started then
    return;
  end if;

  update trade_offers set discussion_started = true where id = p_offer_id;

  insert into messages (offer_id, sender_id, content)
  values (p_offer_id, null, '🤝 取引がはじまりました。メッセージで話し合ってから、承諾するか決めましょう。');

  insert into notifications (user_id, title, body, offer_id)
  values (
    v_offer.offerer_id,
    '取引がはじまりました',
    '「' || v_item_title || '」へのオファーについて、チャットで話し合えるようになりました。',
    p_offer_id
  );
end;
$$;

grant execute on function start_trade_discussion(uuid) to authenticated;
