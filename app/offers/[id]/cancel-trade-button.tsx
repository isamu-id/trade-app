"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const yen = (n: number) => `${n.toLocaleString()}円`;

// 右上の「取引をやめる」ボタン。押すと、確認の画面が出る
export default function CancelTradeButton({
  offerId,
  myPaid,
  myRefund,
  myKept,
  partnerPaid,
}: {
  offerId: string;
  myPaid: boolean;
  myRefund: number; // 自分に返金される金額（手数料を除く）
  myKept: number; // 返金されない手数料
  partnerPaid: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleCancel() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/trade/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offerId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "取引をやめられませんでした。もう一度お試しください。");
        setLoading(false);
        return;
      }
      router.push("/offers");
      router.refresh();
    } catch {
      setError("通信に失敗しました。もう一度お試しください。");
      setLoading(false);
    }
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
            {(myPaid || partnerPaid) && (
              <div className="mt-3 rounded-xl bg-neutral-50 px-3 py-2.5 text-xs leading-relaxed text-subtle">
                {myPaid && (
                  <p>
                    あなたのお支払い：送料 {yen(myRefund)} を返金します。kaecco の手数料 {yen(myKept)} は、返金されません。
                  </p>
                )}
                {partnerPaid && <p className={myPaid ? "mt-1" : ""}>相手のお支払いは、全額が返金されます。</p>}
                <p className="mt-1">返金は、カード会社によって、戻るまで数日かかることがあります。</p>
              </div>
            )}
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
