-- お問い合わせフォームの内容を保存する表
-- Supabase の SQL Editor で実行してください
-- 保存された内容は、Supabase の Table Editor（inquiries）で確認できます

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (char_length(email) between 3 and 200),
  category text not null check (char_length(category) between 1 and 50),
  message text not null check (char_length(message) between 1 and 3000),
  status text not null default 'new',
  created_at timestamptz not null default now()
);

alter table public.inquiries enable row level security;

-- ログインしている人が、自分の名前で送れる（読み取りは、できない。運営者だけが、管理画面で見る）
drop policy if exists "inquiries_insert_own" on public.inquiries;
create policy "inquiries_insert_own" on public.inquiries
  for insert to authenticated
  with check (user_id = auth.uid());
