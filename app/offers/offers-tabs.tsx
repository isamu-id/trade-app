"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/components/Spinner";

type OfferCard = {
  id: string;
  status: "pending" | "accepted" | "completed" | "cancelled" | "rejected";
  isIncoming: boolean;
  discussionStarted: boolean;
  myAccepted: boolean;
  otherAccepted: boolean;
  myItem: { id: string; title: string; images: string[] | null } | null;
  theirItem: { id: string; title: string; images: string[] | null } | null;
  partnerUsername: string;
  partnerId: string;
  unreadCount: number;
  createdAt: string;
  paidBoth?: boolean; // お互いの決済が終わっている
};

function ItemThumb({
  item,
  subLabel,
  alignRight = false,
}: {
  item: OfferCard["myItem"];
  subLabel: string;
  alignRight?: boolean;
}) {
  return (
    <div className={`flex flex-1 items-center gap-2 min-w-0 ${alignRight ? "flex-row-reverse" : ""}`}>
      <div className="h-12 w-12 flex-shrink-0 overflow-hidden rounded-xl bg-neutral-100">
        {item?.images?.[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.images[0]} alt={item?.title ?? ""} className="h-full w-full object-contain" />
        ) : (
          <div className="h-full w-full bg-neutral-100" />
        )}
      </div>
      <div className={`min-w-0 ${alignRight ? "text-right" : ""}`}>
        <p className="truncate text-xs font-medium text-ink">{item?.title ?? "—"}</p>
        <p className="text-[11px] text-subtle truncate">{subLabel}</p>
      </div>
    </div>
  );
}

function confirmTexts(offer: OfferCard) {
  if (offer.status === "accepted") {
    return {
      title: "取引を終了して削除しますか？",
      body: "取引をキャンセルして、この一覧から削除します。2つの商品は出品中に戻り、相手に取引の終了が通知されます。すでに発送している場合は、先に相手と連絡を取ってください。",
      ok: "終了して削除",
    };
  }
  if (offer.status === "pending") {
    return offer.isIncoming
      ? {
          title: "オファーを拒否して削除しますか？",
          body: "このオファーを拒否して、この一覧から削除します。相手に拒否が通知されます。",
          ok: "拒否して削除",
        }
      : {
          title: "オファーを取り消して削除しますか？",
          body: "送ったオファーをキャンセルして、この一覧から削除します。相手にキャンセルが通知されます。",
          ok: "取り消して削除",
        };
  }
  return {
    title: "削除しますか？",
    body: "この一覧から削除します。相手の画面や、評価・取引履歴には影響しません。",
    ok: "削除する",
  };
}

function OfferCardItem({
  offer,
  onRemoved,
}: {
  offer: OfferCard;
  onRemoved: (id: string) => void;
}) {
  const supabase = createClient();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const statusBadge = {
    pending: offer.discussionStarted
      ? { label: "話し合い中", cls: "bg-gold-soft text-gold-ink border border-gold/30" }
      : offer.myAccepted
      ? { label: "相手の承諾待ち", cls: "bg-amber-50 text-amber-600 border border-amber-200" }
      : offer.isIncoming
        ? { label: "あなたへのオファー", cls: "bg-ink text-white" }
        : offer.otherAccepted
          ? { label: "相手は承諾済み", cls: "bg-gold-soft text-gold-ink border border-gold/30" }
          : { label: "承諾待ち", cls: "bg-amber-50 text-amber-600 border border-amber-200" },
    accepted: { label: "取引中", cls: "bg-gold-soft text-gold-ink border border-gold/30" },
    completed: { label: "完了", cls: "bg-neutral-100 text-subtle" },
    cancelled: { label: "キャンセル", cls: "bg-neutral-100 text-subtle" },
    rejected: { label: "拒否", cls: "bg-neutral-100 text-subtle" },
  }[offer.status];

  const texts = confirmTexts(offer);

  async function handleDismiss() {
    setLoading(true);
    setError("");
    const { error: rpcError } = await supabase.rpc("dismiss_trade_offer", {
      p_offer_id: offer.id,
    });
    if (rpcError) {
      setError("削除に失敗しました: " + rpcError.message);
      setLoading(false);
      return;
    }
    setLoading(false);
    setConfirming(false);
    onRemoved(offer.id);
    router.refresh();
  }

  return (
    <div className="relative">
      <Link
        href={`/offers/${offer.id}`}
        className={`block rounded-2xl border bg-white p-4 transition hover:shadow-md ${
          offer.status === "pending" && !offer.myAccepted && (offer.isIncoming || offer.otherAccepted)
            ? "border-l-4 border-l-gold border-y-hairline border-r-hairline"
            : "border-hairline"
        }`}
      >
        {/* 商品画像 */}
        <div className="mb-3 flex items-center gap-2 pr-5">
          <ItemThumb item={offer.theirItem} subLabel={`@${offer.partnerUsername}`} />
          <span className="flex-shrink-0 text-base text-gold-ink">⇄</span>
          <ItemThumb item={offer.myItem} subLabel="自分の商品" alignRight />
        </div>

        {/* ステータス・相手名・未読 */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs text-subtle">@{offer.partnerUsername}</span>
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${statusBadge.cls}`}>
              {statusBadge.label}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {offer.unreadCount > 0 ? (
              <>
                <span className="text-xs text-subtle">新着</span>
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                  {offer.unreadCount}
                </span>
              </>
            ) : offer.status === "completed" ? (
              <span className="text-xs text-subtle">
                {new Date(offer.createdAt).toLocaleDateString("ja-JP", { year: "numeric", month: "long" })}
              </span>
            ) : offer.status === "pending" && !offer.myAccepted && (offer.isIncoming || offer.otherAccepted) ? (
              <span className="text-xs font-medium text-gold-ink">要承諾 →</span>
            ) : offer.status === "pending" && offer.myAccepted ? (
              <span className="text-xs text-subtle">相手の承諾待ち</span>
            ) : (
              <span className="text-xs text-subtle">送信済み</span>
            )}
          </div>
        </div>
      </Link>

      {/* 右上の×ボタン（お互いの決済が終わった取引中の取引では、出さない） */}
      {!(offer.status === "accepted" && offer.paidBoth) && (
      <button
        type="button"
        onClick={() => {
          setError("");
          setConfirming(true);
        }}
        aria-label="このカードを削除"
        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-subtle transition hover:bg-neutral-100 hover:text-ink"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
      )}

      {/* 確認画面 */}
      {confirming && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-5"
          onClick={() => !loading && setConfirming(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-base font-semibold text-ink">{texts.title}</p>
            <p className="mt-2 text-sm leading-relaxed text-subtle">{texts.body}</p>
            {error && <p className="mt-3 text-xs text-red-500">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={loading}
                className="rounded-full border border-hairline px-4 py-2 text-sm text-subtle transition hover:bg-neutral-50 disabled:opacity-50"
              >
                戻る
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                disabled={loading}
                className="flex items-center gap-1.5 rounded-full bg-red-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-600 disabled:opacity-50"
              >
                {loading && <Spinner />}
                {texts.ok}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function OfferSection({
  title,
  offers,
  onRemoved,
}: {
  title: string;
  offers: OfferCard[];
  onRemoved: (id: string) => void;
}) {
  const active = offers.filter((o) => o.status === "accepted" || o.status === "pending");
  const done = offers.filter((o) => o.status === "completed" || o.status === "cancelled");
  const [tab, setTab] = useState<"active" | "done">("active");

  const tabs = [
    { key: "active", label: "取引中", count: active.length },
    { key: "done", label: "取引完了", count: done.length },
  ] as const;

  const current = tab === "active" ? active : done;

  return (
    <section className="mb-12">
      <h1 className="mb-4 text-2xl font-semibold tracking-tight text-ink">{title}</h1>

      {/* タブ */}
      <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex flex-shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm transition ${
              tab === t.key
                ? "bg-gold text-on-gold"
                : "border border-hairline bg-white text-subtle hover:bg-gold-soft hover:text-gold-ink hover:border-gold"
            }`}
          >
            {t.label}
            {t.count > 0 && (
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${tab === t.key ? "bg-on-gold/20 text-on-gold" : "bg-neutral-100 text-subtle"}`}>
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* オファー一覧 */}
      {current.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-hairline py-12 text-center">
          <p className="text-sm text-subtle">
            {tab === "active" ? "取引中の商品はありません" : "完了したオファーはありません"}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {current.map((offer) => (
            <OfferCardItem key={offer.id} offer={offer} onRemoved={onRemoved} />
          ))}
        </div>
      )}
    </section>
  );
}

export default function OffersTabs({ offers: allOffers }: { offers: OfferCard[] }) {
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const offers = allOffers.filter((o) => !removedIds.includes(o.id));
  const handleRemoved = (id: string) => setRemovedIds((prev) => [...prev, id]);

  return (
    <>
      <OfferSection
        title="オファーされたもの"
        offers={offers.filter((o) => o.isIncoming)}
        onRemoved={handleRemoved}
      />
      <OfferSection
        title="オファーしたもの"
        offers={offers.filter((o) => !o.isIncoming)}
        onRemoved={handleRemoved}
      />
    </>
  );
}
