-- 商品への質問を、リアルタイムで更新するための設定
-- Supabase の SQL Editor で実行してください
-- 「すでに追加されています」というエラーが出た場合は、設定ずみなので、そのままで大丈夫です

alter publication supabase_realtime add table public.questions;
