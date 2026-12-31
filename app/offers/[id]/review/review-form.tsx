"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/components/Spinner";
import TradeCompleteCelebration from "@/components/TradeCompleteCelebration";
import { markCelebrated } from "@/lib/celebration";

type Props = {
  offerId: string;
  reviewerId: string;
  revieweeId: string;
  revieweeUsername: string;
  tradeSummary: string;
  partnerReviewed?: boolean;
};

export default function ReviewForm({ offerId, reviewerId, revieweeId, revieweeUsername, tradeSummary, partnerReviewed = false }: Props) {
  const supabase = createClient();
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<"both" | "waiting" | null>(null);

  function handleOpenConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (rating === 0) { setError("評価を選択してください"); return; }
    setError(null);
    setConfirming(true);
  }

  async function handleSubmit() {
    setLoading(true);
    setError(null);

    const { error: insertError } = await supabase.from("reviews").insert({
      offer_id: offerId,
      reviewer_id: reviewerId,
      reviewee_id: revieweeId,
      rating,
      comment: comment.trim() || null,
    });

    if (insertError) {
      setLoading(false);
      setConfirming(false);
      setError(
        insertError.code === "23505"
          ? "この取引への評価はすでに送信されています"
          : insertError.message
      );
      return;
    }
    setLoading(false);
    setConfirming(false);
    // 相手の評価もそろっていれば、お祝いを出す。まだなら、相手の評価が終わったときに、取引画面で出す
    if (partnerReviewed) markCelebrated(offerId);
    setDone(partnerReviewed ? "both" : "waiting");
  }

  function handleGoHome() {
    router.push("/");
    router.refresh();
  }

  function handleCloseCelebration() {
    router.push(`/offers/${offerId}`);
    router.refresh();
  }

  const stars = [1, 2, 3, 4, 5];

  return (
    <div className="rounded-2xl border border-hairline bg-white p-6">
      <p className="text-base font-medium text-ink mb-1">@{revieweeUsername}を評価する</p>
      <p className="text-xs text-subtle mb-6">{tradeSummary}</p>

      <form onSubmit={handleOpenConfirm} className="flex flex-col gap-5">
        {/* 星評価 */}
        <div className="text-center">
          <p className="text-xs text-subtle mb-3">総合評価</p>
          <div className="flex justify-center gap-2 mb-2">
            {stars.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setRating(s)}
                onMouseEnter={() => setHovered(s)}
                onMouseLeave={() => setHovered(0)}
                className="text-4xl transition-transform hover:scale-110"
                style={{ color: s <= (hovered || rating) ? "#f59e0b" : "#e5e7eb" }}
                aria-label={`${s}星`}
              >
                ★
              </button>
            ))}
          </div>
          <p className="text-xs text-subtle">
            {rating === 0 ? "星を選択してください" : `${rating} / 5`}
          </p>
        </div>

        {/* コメント */}
        <div>
          <label className="mb-1.5 block text-xs text-subtle">コメント（任意）</label>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="取引の感想を書いてください"
            maxLength={300}
            className="h-20 w-full rounded-2xl border border-hairline px-4 py-3 text-sm text-ink outline-none transition focus:border-gold focus:ring-4 focus:ring-gold-soft resize-none"
          />
          <p className="text-right text-xs text-subtle mt-1">{comment.length} / 300</p>
        </div>

        {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-500">{error}</p>}

        <p className="text-xs text-subtle leading-relaxed">評価は確定すると変更できません。内容をよく確認してください。</p>

        <button
          type="submit"
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-full bg-gold py-3.5 text-sm font-medium text-on-gold transition hover:bg-gold/90 disabled:opacity-50"
        >
          評価を確認する
        </button>
      </form>
      {done === "both" && <TradeCompleteCelebration onClose={handleCloseCelebration} onGoHome={handleGoHome} />}
      {done === "waiting" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-5">
          <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl">
            <p className="text-base font-semibold text-ink">評価を送りました</p>
            <p className="mt-2 text-sm leading-relaxed text-subtle">
              相手の評価もそろうと、取引画面で、取引完了のお知らせが出ます。
            </p>
            <button
              type="button"
              onClick={handleCloseCelebration}
              className="mt-5 w-full rounded-full bg-gold py-3 text-sm font-medium text-on-gold transition hover:bg-gold/90"
            >
              取引画面にもどる
            </button>
            <button
              type="button"
              onClick={handleGoHome}
              className="mt-2 w-full rounded-full border border-hairline py-3 text-sm text-subtle transition hover:bg-neutral-50"
            >
              トップ画面にもどる
            </button>
          </div>
        </div>
      )}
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
            <p className="text-base font-semibold text-ink">この評価で確定しますか？</p>
            <div className="mt-3 rounded-xl bg-neutral-50 px-4 py-3">
              <p className="text-xs text-subtle">@{revieweeUsername}さんへの評価</p>
              <p className="mt-1 text-2xl" style={{ color: "#f59e0b" }} aria-label={`${rating}星`}>
                {"★".repeat(rating)}
                <span style={{ color: "#e5e7eb" }}>{"★".repeat(5 - rating)}</span>
              </p>
              {comment.trim() && (
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-ink">{comment.trim()}</p>
              )}
            </div>
            <p className="mt-3 text-sm leading-relaxed text-subtle">
              確定すると、あとから変更や取り消しはできません。
            </p>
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
                onClick={handleSubmit}
                disabled={loading}
                className="flex items-center gap-1.5 rounded-full bg-gold px-4 py-2 text-sm font-medium text-on-gold transition hover:bg-gold/90 disabled:opacity-50"
              >
                {loading && <Spinner />}
                確定する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
