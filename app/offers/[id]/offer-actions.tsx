"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/components/Spinner";
import CancelOfferButton from "./cancel-offer-button";
import type { ShippingType } from "@/lib/shipping/type";

// 取引が成立したときに、チャットに出すお知らせ（配送形式に合わせる）
function establishedMessage(mode: ShippingType): string {
  if (mode === "anonymous") {
    return "🎉 取引が成立しました。この取引は匿名配送です。「匿名配送」のカードで、荷物のサイズを選んで、送料のお支払いをしてください。お互いのお支払いが終わると、発送用のQRコードが表示されます。";
  }
  if (mode === "standard") {
    return "🎉 取引が成立しました。この取引は一般配送です。メッセージで、住所や受け渡し日時などを確認し合いましょう。商品を発送したら、「発送しました」ボタンを押してください。";
  }
  return "🎉 取引が成立しました。匿名配送を使う場合は、「匿名配送」のカードで、荷物のサイズを選んで、送料のお支払いをしてください。自分で発送する場合は、メッセージで住所や受け渡し日時などを確認し合い、発送したら「発送しました」ボタンを押してください。";
}

export default function OfferActions({
  offerId,
  isReceiver,
  myAccepted,
  otherAccepted,
  shippingMode = "both",
}: {
  offerId: string;
  isReceiver: boolean;
  myAccepted: boolean;
  otherAccepted: boolean;
  shippingMode?: ShippingType;
}) {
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

      const { data: established, error } = await supabase.rpc("accept_trade_offer", {
        offer_id: offerId,
      });
      if (error) {
        alert("承諾に失敗しました: " + error.message);
        setLoading(false);
        return;
      }

      // 両方が承諾して取引が成立したときだけ、システムメッセージをチャットに保存
      if (established === true) {
        await supabase.from("messages").insert({
          offer_id: offerId,
          sender_id: auth.user.id,
          content: establishedMessage(shippingMode),
        });
      }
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

  // 自分はすでに承諾済み：相手の承諾待ち
  if (myAccepted) {
    return (
      <div className="flex items-center gap-2">
        <CancelOfferButton offerId={offerId} />
      </div>
    );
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
      {isReceiver ? (
        <button
          onClick={handleReject}
          disabled={loading}
          className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-hairline px-3.5 py-1.5 text-xs text-subtle transition hover:bg-neutral-50 disabled:opacity-50"
        >
          {loading && <Spinner color="gray" />}
          取引をことわる
        </button>
      ) : (
        <CancelOfferButton offerId={offerId} />
      )}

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
              {otherAccepted
                ? "相手はすでに承諾しています。あなたが承諾すると取引が成立し、2つの商品は取引中になります。この商品への他のオファーは自動的に取り下げられます。"
                : "あなたが承諾します。相手も承諾すると取引が成立し、2つの商品は取引中になります。"}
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
