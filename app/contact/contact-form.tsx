"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/components/Spinner";

const CATEGORIES = [
  "サービスについての質問",
  "取引のトラブル",
  "匿名配送・お支払いについて",
  "不具合の報告",
  "退会のお申し込み",
  "その他",
];

export default function ContactForm({ userId, defaultEmail }: { userId: string; defaultEmail: string }) {
  const supabase = createClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState(defaultEmail);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim()) { setError("お名前（ニックネームでも大丈夫です）を入力してください"); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError("返信を受け取る、メールアドレスを入力してください"); return; }
    if (!message.trim()) { setError("お問い合わせの内容を入力してください"); return; }

    setLoading(true);
    const { error: insertError } = await supabase.from("inquiries").insert({
      user_id: userId,
      name: name.trim(),
      email: email.trim(),
      category,
      message: message.trim(),
    });
    setLoading(false);
    if (insertError) {
      setError("送信できませんでした。しばらくしてから、もう一度お試しください");
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="rounded-2xl bg-gold-soft px-5 py-8 text-center">
        <p className="text-base font-medium text-gold-ink">お問い合わせを送りました</p>
        <p className="mt-2 text-sm leading-relaxed text-gold-ink/80">
          内容を確認して、ご入力のメールアドレスに、ご連絡します。しばらくお待ちください。
        </p>
      </div>
    );
  }

  const inputCls =
    "w-full rounded-xl border border-hairline bg-white px-4 py-3 text-sm text-ink outline-none transition focus:border-gold";

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-subtle">お名前（ニックネームでも大丈夫です）</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className={inputCls} autoComplete="name" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-subtle">返信を受け取るメールアドレス</span>
        <input value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} className={inputCls} type="email" autoComplete="email" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-subtle">お問い合わせの種類</span>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-subtle">お問い合わせの内容</span>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={3000} rows={7} className={`${inputCls} resize-none`} placeholder="取引についてのお問い合わせは、相手のユーザー名や、いつごろの取引かも、書いてください" />
        <span className="text-right text-xs text-subtle">{message.length} / 3000</span>
      </label>

      {error && <p className="text-sm text-red-500">{error}</p>}

      <button
        type="submit"
        disabled={loading}
        className="flex items-center justify-center gap-2 rounded-full bg-gold py-3 text-sm font-medium text-on-gold transition hover:bg-gold/90 disabled:opacity-50"
      >
        {loading && <Spinner />}
        送信する
      </button>
    </form>
  );
}
