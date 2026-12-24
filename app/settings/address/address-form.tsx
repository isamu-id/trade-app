"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/components/Spinner";

type Initial = { fullName: string; postalCode: string; address: string; phone: string } | null;

export default function AddressForm({
  userId,
  initial,
  next,
}: {
  userId: string;
  initial: Initial;
  next: string;
}) {
  const supabase = createClient();
  const router = useRouter();
  const [fullName, setFullName] = useState(initial?.fullName ?? "");
  const [postalCode, setPostalCode] = useState(initial?.postalCode ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaved(false);

    const zip = postalCode.replace(/[^0-9]/g, "");
    if (zip.length !== 7) { setError("郵便番号は、7桁の数字で入力してください"); return; }
    const tel = phone.replace(/[^0-9]/g, "");
    if (tel.length < 10 || tel.length > 11) { setError("電話番号は、10桁か11桁の数字で入力してください"); return; }
    if (!fullName.trim() || !address.trim()) { setError("氏名と住所を入力してください"); return; }

    setLoading(true);
    const { error: upsertError } = await supabase.from("shipping_addresses").upsert({
      user_id: userId,
      full_name: fullName.trim(),
      postal_code: `${zip.slice(0, 3)}-${zip.slice(3)}`,
      address: address.trim(),
      phone: tel,
      updated_at: new Date().toISOString(),
    });
    setLoading(false);

    if (upsertError) {
      setError("保存できませんでした: " + upsertError.message);
      return;
    }
    setSaved(true);
    if (next !== "/settings") {
      router.push(next);
      router.refresh();
    }
  }

  const inputCls =
    "w-full rounded-xl border border-hairline bg-white px-4 py-3 text-sm text-ink outline-none transition focus:border-gold";

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-subtle">氏名（荷物を受け取る方）</span>
        <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputCls} placeholder="山田 太郎" autoComplete="name" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-subtle">郵便番号</span>
        <input value={postalCode} onChange={(e) => setPostalCode(e.target.value)} className={inputCls} placeholder="123-4567" inputMode="numeric" autoComplete="postal-code" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-subtle">住所（都道府県から、建物名・部屋番号まで）</span>
        <textarea value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} rows={3} placeholder="東京都千代田区1-1-1 サンプルビル101" autoComplete="street-address" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-subtle">電話番号（配送業者からの連絡用）</span>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} placeholder="09012345678" inputMode="tel" autoComplete="tel" />
      </label>

      {error && <p className="text-sm text-red-500">{error}</p>}
      {saved && <p className="text-sm text-gold-ink">住所を保存しました。</p>}

      <button
        type="submit"
        disabled={loading}
        className="flex items-center justify-center gap-2 rounded-full bg-gold py-3 text-sm font-medium text-on-gold transition hover:bg-gold/90 disabled:opacity-50"
      >
        {loading && <Spinner />}
        保存する
      </button>
    </form>
  );
}
