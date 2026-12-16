"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/components/Spinner";

export default function OfferActions({ offerId }: { offerId: string }) {
  const supabase = createClient();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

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
    router.refresh();
  }

  function handleReject() {
    if (!window.confirm("この取引をことわりますか？")) return;
    updateStatus("rejected");
  }

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={() => updateStatus("accepted")}
        disabled={loading}
        className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gold px-3.5 py-1.5 text-xs font-medium text-on-gold transition hover:bg-gold/90 disabled:opacity-50"
      >
        {loading && <Spinner />}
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
    </div>
  );
}
