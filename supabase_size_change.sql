-- 発送サイズの変更（差額の追加払い・一部返金、QRの出し直し）用
-- Supabase の SQL Editor で実行してください

alter table public.shipments
  add column if not exists payment_intents jsonb not null default '[]'::jsonb,
  add column if not exists qr_revision integer not null default 0;
