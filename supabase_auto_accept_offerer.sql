-- オファーを送った側は、送った時点で承諾したことにする
-- （supabase_both_accept.sql を先に実行してください）
-- これで、受けた側が承諾した時点で取引が成立する

-- 新しいオファーは、送った側が自動で承諾済みになる
create or replace function set_offerer_accepted()
returns trigger
language plpgsql
as $$
begin
  new.offerer_accepted := true;
  return new;
end;
$$;

drop trigger if exists trg_set_offerer_accepted on public.trade_offers;
create trigger trg_set_offerer_accepted
  before insert on public.trade_offers
  for each row execute function set_offerer_accepted();

-- すでに届いている未回答のオファーも、送った側は承諾済みにする
update public.trade_offers
set offerer_accepted = true
where status = 'pending' and offerer_accepted = false;
