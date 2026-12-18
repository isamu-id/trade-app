"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/components/Spinner";

export type SentOffer = {
  id: string;
  status: "pending" | "rejected";
  createdAt: string;
  discussionStarted: boolean;
  myItem: { title: string; image: string | null };
  theirItem: { title: string; image: string | null };
  partnerUsername: string;
  partnerId: string;
};

function timeAgo(iso: string) {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "たった今";
  if (min < 60) return `${min}分前`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour}時間前`;
  const day = Math.floor(hour / 24);
  if (day < 30) return `${day}日前`;
  return new Date(iso).toLocaleDateString("ja-JP", { month: "long", day: "numeric" });
}

function Thumb({ image, title }: { image: string | null; title: string }) {
  return (
    <div className="h-12 w-12 flex-shrink-0 overflow-hidden rounded-xl bg-neutral-100">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt={title} className="h-full w-full object-contain" />
      ) : null}
    </div>
  );
}

export default function SentOffers({ offers }: { offers: SentOffer[] }) {
  const supabase = createClient();
  const router = useRouter();
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [target, setTarget] = useState<SentOffer | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const list = offers.filter((o) => !removedIds.includes(o.id));
  const waiting = list.filter((o) => o.status === "pending");
  const rejected = list.filter((o) => o.status === "rejected");

  async function handleConfirm() {
    if (!target) return;
    setLoading(true);
    setError("");
    const { error: rpcError } = await supabase.rpc("dismiss_trade_offer", { p_offer_id: target.id });
    if (rpcError) {
      setError("失敗しました: " + rpcError.message);
      setLoading(false);
      return;
    }
    setRemovedIds((prev) => [...prev, target.id]);
    setLoading(false);
    setTarget(null);
    router.refresh();
  }

  function Card({ o }: { o: SentOffer }) {
    return (
      <div className="rounded-2xl border border-hairline bg-white p-4">
        <Link href={`/offers/${o.id}`} className="block">
          <div className="mb-3 flex items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Thumb image={o.theirItem.image} title={o.theirItem.title} />
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-ink">{o.theirItem.title}</p>
                <p className="truncate text-[11px] text-subtle">@{o.partnerUsername}</p>
              </div>
            </div>
            <span className="flex-shrink-0 text-base text-gold-ink">⇄</span>
            <div className="flex min-w-0 flex-1 flex-row-reverse items-center gap-2">
              <Thumb image={o.myItem.image} title={o.myItem.title} />
              <div className="min-w-0 text-right">
                <p className="truncate text-xs font-medium text-ink">{o.myItem.title}</p>
                <p className="text-[11px] text-subtle">自分の商品</p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {o.status === "pending" && o.discussionStarted ? (
              <span className="rounded-full border border-gold/30 bg-gold-soft px-2.5 py-0.5 text-[11px] font-medium text-gold-ink">
                話し合い中
              </span>
            ) : o.status === "pending" ? (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-600">
                返事待ち
              </span>
            ) : (
              <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-[11px] font-medium text-subtle">
                ことわられました
              </span>
            )}
            <span className="text-[11px] text-subtle">{timeAgo(o.createdAt)}に送信</span>
          </div>
        </Link>
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => { setError(""); setTarget(o); }}
            className="rounded-full border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-medium text-red-500 transition hover:border-red-300 hover:bg-red-100"
          >
            {o.status === "pending" ? "オファーを取り消す" : "一覧から削除"}
          </button>
        </div>
      </div>
    );
  }

  if (list.length === 0) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-hairline py-16 text-center">
        <p className="text-sm text-subtle">返事待ちのオファーはありません</p>
        <Link href="/offers" className="mt-3 inline-block text-xs text-gold-ink hover:underline">
          取引中のアイテムを見る →
        </Link>
      </div>
    );
  }

  return (
    <>
      {waiting.length > 0 && (
        <div className="mb-8 flex flex-col gap-3">
          {waiting.map((o) => <Card key={o.id} o={o} />)}
        </div>
      )}

      {rejected.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-medium text-subtle">ことわられたもの</h2>
          <div className="flex flex-col gap-3">
            {rejected.map((o) => <Card key={o.id} o={o} />)}
          </div>
        </section>
      )}

      {target && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-5"
          onClick={() => !loading && setTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-base font-semibold text-ink">
              {target.status === "pending" ? "オファーを取り消しますか？" : "削除しますか？"}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-subtle">
              {target.status === "pending"
                ? "送ったオファーをキャンセルして、この一覧から削除します。相手にキャンセルが通知されます。"
                : "この一覧から削除します。"}
            </p>
            {error && <p className="mt-3 text-xs text-red-500">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTarget(null)}
                disabled={loading}
                className="rounded-full border border-hairline px-4 py-2 text-sm text-subtle transition hover:bg-neutral-50 disabled:opacity-50"
              >
                戻る
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={loading}
                className="flex items-center gap-1.5 rounded-full bg-red-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-600 disabled:opacity-50"
              >
                {loading && <Spinner />}
                {target.status === "pending" ? "取り消す" : "削除する"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
