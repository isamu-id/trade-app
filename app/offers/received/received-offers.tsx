"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/components/Spinner";

export type ReceivedOffer = {
  id: string;
  createdAt: string;
  offererId: string;
  username: string;
  avatarUrl: string | null;
  ratingAvg: number | null;
  ratingCount: number;
  offerItem: { title: string; image: string | null; condition: string | null };
  discussionStarted: boolean;
};

export type ReceivedGroup = {
  item: { id: string; title: string; image: string | null; desired: string | null };
  offers: ReceivedOffer[];
};

type SortKey = "new" | "rating";

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "たった今";
  if (min < 60) return `${min}分前`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour}時間前`;
  const day = Math.floor(hour / 24);
  if (day < 30) return `${day}日前`;
  return new Date(iso).toLocaleDateString("ja-JP", { month: "long", day: "numeric" });
}

function isNew(iso: string) {
  return Date.now() - new Date(iso).getTime() < 24 * 60 * 60 * 1000;
}

type Pending = { offer: ReceivedOffer; itemTitle: string; kind: "accept" | "reject"; othersCount: number };

export default function ReceivedOffers({ groups }: { groups: ReceivedGroup[] }) {
  const supabase = createClient();
  const router = useRouter();
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [sorts, setSorts] = useState<Record<string, SortKey>>({});
  const [pending, setPending] = useState<Pending | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const visibleGroups = groups
    .map((g) => ({ ...g, offers: g.offers.filter((o) => !removedIds.includes(o.id)) }))
    .filter((g) => g.offers.length > 0);

  const total = visibleGroups.reduce((n, g) => n + g.offers.length, 0);

  async function handleConfirm() {
    if (!pending) return;
    setLoading(true);
    setError("");
    const { offer, kind } = pending;

    if (kind === "accept") {
      const { error: rpcError } = await supabase.rpc("start_trade_discussion", {
        p_offer_id: offer.id,
      });
      if (rpcError) {
        setError("取引をはじめられませんでした: " + rpcError.message);
        setLoading(false);
        return;
      }
      // チャットに移動して話し合う
      setLoading(false);
      setPending(null);
      router.push(`/offers/${offer.id}`);
      return;
    } else {
      const { error: updError } = await supabase
        .from("trade_offers")
        .update({ status: "rejected" })
        .eq("id", offer.id)
        .eq("status", "pending");
      if (updError) {
        setError("ことわれませんでした: " + updError.message);
        setLoading(false);
        return;
      }
    }

    setRemovedIds((prev) => [...prev, offer.id]);
    setLoading(false);
    setPending(null);
    router.refresh();
  }

  if (total === 0) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-hairline py-16 text-center">
        <p className="text-sm text-subtle">答えていないオファーはありません</p>
        <Link href="/offers" className="mt-3 inline-block text-xs text-gold-ink hover:underline">
          取引中のアイテムを見る →
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="mb-5 flex items-center gap-2 text-sm">
        <span className="rounded-full bg-gold px-3 py-1 text-xs font-medium text-on-gold">未回答 {total}件</span>
        <span className="text-xs text-subtle">{visibleGroups.length}個の商品に届いています</span>
      </div>

      <div className="flex flex-col gap-8">
        {visibleGroups.map((g) => {
          const sort = sorts[g.item.id] ?? "new";
          const offers = [...g.offers].sort((a, b) =>
            sort === "rating"
              ? (b.ratingAvg ?? -1) - (a.ratingAvg ?? -1) ||
                new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
              : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );

          return (
            <section key={g.item.id}>
              {/* 自分の商品 */}
              <div className="mb-3 rounded-2xl bg-gold-soft px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 flex-shrink-0 overflow-hidden rounded-xl bg-white">
                    {g.item.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={g.item.image} alt={g.item.title} className="h-full w-full object-contain" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{g.item.title}</p>
                    <p className="text-xs text-gold-ink">{g.offers.length}件のオファー</p>
                  </div>
                  {g.offers.length > 1 && (
                    <div className="flex flex-shrink-0 overflow-hidden rounded-full border border-gold/30 bg-white text-[11px]">
                      {([["new", "新しい順"], ["rating", "評価順"]] as const).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setSorts((prev) => ({ ...prev, [g.item.id]: key }))}
                          className={`px-2.5 py-1 transition ${sort === key ? "bg-gold text-on-gold" : "text-subtle"}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {g.item.desired && (
                  <p className="mt-2 text-xs text-gold-ink/80">交換したいもの：{g.item.desired}</p>
                )}
              </div>

              {/* オファー一覧 */}
              <div className="flex flex-col gap-3">
                {offers.map((o) => (
                  <div key={o.id} className="rounded-2xl border border-hairline bg-white p-4">
                    <Link href={`/offers/${o.id}`} className="flex items-center gap-3">
                      <div className="h-16 w-16 flex-shrink-0 overflow-hidden rounded-xl bg-neutral-100">
                        {o.offerItem.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={o.offerItem.image} alt={o.offerItem.title} className="h-full w-full object-contain" />
                        ) : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-medium text-ink">{o.offerItem.title}</p>
                          {isNew(o.createdAt) && (
                            <span className="flex-shrink-0 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">NEW</span>
                          )}
                        </div>
                        {o.offerItem.condition && (
                          <p className="text-[11px] text-subtle">{o.offerItem.condition}</p>
                        )}
                        <p className="mt-1 text-xs text-subtle">
                          @{o.username}
                          <span className="mx-1.5">・</span>
                          {o.ratingAvg !== null ? (
                            <span>
                              <span style={{ color: "#f59e0b" }}>★</span> {o.ratingAvg.toFixed(1)}（{o.ratingCount}件）
                            </span>
                          ) : (
                            <span>評価なし</span>
                          )}
                        </p>
                        <p className="text-[11px] text-subtle">
                          {timeAgo(o.createdAt)}
                          
                        </p>
                      </div>
                      <span className="flex-shrink-0 text-subtle" aria-hidden="true">›</span>
                    </Link>

                    {o.discussionStarted ? (
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="rounded-full border border-gold/30 bg-gold-soft px-2.5 py-0.5 text-[11px] font-medium text-gold-ink">話し合い中</span>
                        <Link
                          href={`/offers/${o.id}`}
                          className="rounded-full bg-gold px-3.5 py-1.5 text-xs font-medium text-on-gold transition hover:bg-gold/90"
                        >
                          チャットを開く
                        </Link>
                      </div>
                    ) : (
                      <div className="mt-3 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => { setError(""); setPending({ offer: o, itemTitle: g.item.title, kind: "reject", othersCount: g.offers.length - 1 }); }}
                          className="rounded-full border border-hairline px-3.5 py-1.5 text-xs text-subtle transition hover:bg-neutral-50"
                        >
                          取引をことわる
                        </button>
                        <button
                          type="button"
                          onClick={() => { setError(""); setPending({ offer: o, itemTitle: g.item.title, kind: "accept", othersCount: g.offers.length - 1 }); }}
                          className="rounded-full bg-gold px-3.5 py-1.5 text-xs font-medium text-on-gold transition hover:bg-gold/90"
                        >
                          取引をはじめる
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {/* 確認画面 */}
      {pending && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-5"
          onClick={() => !loading && setPending(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-base font-semibold text-ink">
              {pending.kind === "accept" ? "取引をはじめますか？" : "このオファーをことわりますか？"}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-subtle">
              @{pending.offer.username}さんの「{pending.offer.offerItem.title}」と、あなたの「{pending.itemTitle}」の交換です。
            </p>
            <p className="mt-2 text-sm leading-relaxed text-subtle">
              {pending.kind === "accept"
                ? "チャットが開いて、相手と話し合えるようになります。承諾（取引の成立）は、話し合ったあとにできます。"
                : "相手にことわったことが伝わります。"}
            </p>
            {error && <p className="mt-3 text-xs text-red-500">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPending(null)}
                disabled={loading}
                className="rounded-full border border-hairline px-4 py-2 text-sm text-subtle transition hover:bg-neutral-50 disabled:opacity-50"
              >
                戻る
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={loading}
                className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition disabled:opacity-50 ${
                  pending.kind === "accept" ? "bg-gold text-on-gold hover:bg-gold/90" : "bg-red-500 text-white hover:bg-red-600"
                }`}
              >
                {loading && <Spinner />}
                {pending.kind === "accept" ? "はじめる" : "ことわる"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
