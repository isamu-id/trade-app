"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/components/Spinner";

export default function OfferDecision({ offerId }: { offerId: string }) {
  const supabase = createClient();
  const router = useRouter();
  const [confirm, setConfirm] = useState<"accept" | "reject" | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleConfirm() {
    if (!confirm) return;
    setLoading(true);
    setError("");

    if (confirm === "accept") {
      const { error: rpcError } = await supabase.rpc("start_trade_discussion", {
        p_offer_id: offerId,
      });
      if (rpcError) {
        setError("取引をはじめられませんでした: " + rpcError.message);
        setLoading(false);
        return;
      }
    } else {
      const { error: updError } = await supabase
        .from("trade_offers")
        .update({ status: "rejected" })
        .eq("id", offerId)
        .eq("status", "pending");
      if (updError) {
        setError("ことわれませんでした: " + updError.message);
        setLoading(false);
        return;
      }
    }

    setLoading(false);
    setConfirm(null);
    router.refresh();
  }

  return (
    <>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => { setError(""); setConfirm("reject"); }}
          className="flex-1 rounded-full border border-hairline py-3 text-sm text-subtle transition hover:bg-neutral-50"
        >
          取引をことわる
        </button>
        <button
          type="button"
          onClick={() => { setError(""); setConfirm("accept"); }}
          className="flex-1 rounded-full bg-gold py-3 text-sm font-medium text-on-gold transition hover:bg-gold/90"
        >
          取引をはじめる
        </button>
      </div>

      {confirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-5"
          onClick={() => !loading && setConfirm(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-base font-semibold text-ink">
              {confirm === "accept" ? "取引をはじめますか？" : "このオファーをことわりますか？"}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-subtle">
              {confirm === "accept"
                ? "チャットが開いて、相手と話し合えるようになります。承諾（取引の成立）は、話し合ったあとにできます。"
                : "相手にことわったことが伝わります。"}
            </p>
            {error && <p className="mt-3 text-xs text-red-500">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirm(null)}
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
                  confirm === "accept" ? "bg-gold text-on-gold hover:bg-gold/90" : "bg-red-500 text-white hover:bg-red-600"
                }`}
              >
                {loading && <Spinner />}
                {confirm === "accept" ? "はじめる" : "ことわる"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
