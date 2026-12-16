"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/components/Spinner";

export default function OfferActions({ offerId }: { offerId: string }) {
  const supabase = createClient();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [confirmingAccept, setConfirmingAccept] = useState(false);

  async function updateStatus(status: "accepted" | "rejected") {
    setLoading(true);

    if (status === "accepted") {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        setLoading(false);
        return;
      }

      const { error } = await supabase.rpc("accept_trade_offer", {
        offer_id: offerId,
      });
      if (error) {
        alert("承諾に失敗しました: " + error.message);
        setLoading(false);
        return;
      }

      // 取引成立のシステムメッセージをチャットに保存
      await supabase.from("messages").insert({
        offer_id: offerId,
        sender_id: auth.user.id,
        content: "🎉 取引が成立しました。メッセージを送って、住所や受け渡し場所を確認しましょう。商品を発送したら発送しましたボタンを押してください。",
      });
    } else {
      await supabase.from("trade_offers").update({ status }).eq("id", offerId);
    }

    setLoading(false);
    setConfirmingAccept(false);
    router.refresh();
  }

  function handleReject() {
    if (!window.confirm("この取引をことわりますか？")) return;
    updateStatus("rejected");
  }

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={() => setConfirmingAccept(true)}
        disabled={loading}
        className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gold px-3.5 py-1.5 text-xs font-medium text-on-gold transition hover:bg-gold/90 disabled:opacity-50"
      >
        承諾する
      </button>
      <button
        onClick={handleReject}
        disabled={loading}
        className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-hairline px-3.5 py-1.5 text-xs text-subtle transition hover:bg-neutral-50 disabled:opacity-50"
      >
        {loading && <Spinner color="gray" />}
        取引をことわる
      </button>
      {confirmingAccept && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-5"
          onClick={() => !loading && setConfirmingAccept(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-base font-semibold text-ink">このオファーを承諾しますか？</p>
            <p className="mt-2 text-sm leading-relaxed text-subtle">
              承諾すると取引が成立し、2つの商品は取引中になります。メッセージで受け渡し方法を相談しましょう。
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmingAccept(false)}
                disabled={loading}
                className="rounded-full border border-hairline px-4 py-2 text-sm text-subtle transition hover:bg-neutral-50 disabled:opacity-50"
              >
                戻る
              </button>
              <button
                type="button"
                onClick={() => updateStatus("accepted")}
                disabled={loading}
                className="flex items-center gap-1.5 rounded-full bg-gold px-4 py-2 text-sm font-medium text-on-gold transition hover:bg-gold/90 disabled:opacity-50"
              >
                {loading && <Spinner />}
                承諾する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
