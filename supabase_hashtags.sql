-- ハッシュタグ機能
-- Supabase の SQL Editor で実行してください

-- ① タグの表（同じ名前は1つだけ。全角・半角、大文字・小文字は同じ名前として扱う）
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 20),
  name_key text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.tags enable row level security;

drop policy if exists "tags_select_all" on public.tags;
create policy "tags_select_all" on public.tags for select using (true);

drop policy if exists "tags_insert_auth" on public.tags;
create policy "tags_insert_auth" on public.tags
  for insert with check (auth.uid() is not null);

-- ② 商品とタグのつながり
create table if not exists public.item_tags (
  item_id uuid not null references public.items(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (item_id, tag_id)
);

create index if not exists item_tags_tag_id_idx on public.item_tags(tag_id);

alter table public.item_tags enable row level security;

drop policy if exists "item_tags_select_all" on public.item_tags;
create policy "item_tags_select_all" on public.item_tags for select using (true);

drop policy if exists "item_tags_insert_owner" on public.item_tags;
create policy "item_tags_insert_owner" on public.item_tags
  for insert with check (
    exists (select 1 from public.items i where i.id = item_id and i.owner_id = auth.uid())
  );

drop policy if exists "item_tags_delete_owner" on public.item_tags;
create policy "item_tags_delete_owner" on public.item_tags
  for delete using (
    exists (select 1 from public.items i where i.id = item_id and i.owner_id = auth.uid())
  );

-- ③ 1つの商品に付けられるタグは5個まで（サーバー側でも止める）
create or replace function public.check_item_tag_limit()
returns trigger
language plpgsql
as $$
begin
  if (select count(*) from public.item_tags where item_id = new.item_id) >= 5 then
    raise exception 'tag limit exceeded';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_check_item_tag_limit on public.item_tags;
create trigger trg_check_item_tag_limit
  before insert on public.item_tags
  for each row execute function public.check_item_tag_limit();
