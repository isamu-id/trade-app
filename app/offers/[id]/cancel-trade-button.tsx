"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// 右上の「取引をやめる」ボタン。押すと、確認の画面が出る
export default function CancelTradeButton({ offerId }: { offerId: string }) {
  const supabase = createClient();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleCancel() {
    setLoading(true);
    setError("");
    const { error: rpcError } = await supabase.rpc("dismiss_trade_offer", { p_offer_id: offerId });
    if (rpcError) {
      setLoading(false);
      setError(
        rpcError.message?.includes("after both payments")
          ? "お互いのお支払いが終わっているため、取引をやめることはできません。"
          : "取引をやめられませんでした。もう一度お試しください。"
      );
      return;
    }
    router.push("/offers");
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => { setOpen(true); setError(""); }}
        className="rounded-full border border-gold/30 bg-gold-soft px-3 py-1 text-xs font-medium text-gold-ink transition hover:bg-gold hover:text-on-gold"
      >
        取引をやめる
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-trade-title"
          onClick={() => { if (!loading) setOpen(false); }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <p id="cancel-trade-title" className="text-base font-medium text-ink">取引をやめますか？</p>
            <p className="mt-2 text-sm leading-relaxed text-subtle">
              取引をやめると、この取引は中止されて、元に戻せません。相手にも、中止したことが知らされます。
            </p>
            {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={loading}
                className="flex-1 rounded-full border border-hairline py-2.5 text-sm text-subtle transition hover:bg-neutral-50 disabled:opacity-50"
              >
                やめない
              </button>
              <button
                type="button"
                onClick={handleCancel}
                disabled={loading}
                className="flex-1 rounded-full bg-gold py-2.5 text-sm font-medium text-on-gold transition hover:bg-gold/90 disabled:opacity-50"
              >
                {loading ? "処理中…" : "取引をやめる"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
