-- 設定の色を、端末ではなくアカウントに保存する
-- （どの端末でも、ログインすれば同じ色になる）

alter table public.profiles
  add column if not exists theme_color text,
  add column if not exists theme_text text;
