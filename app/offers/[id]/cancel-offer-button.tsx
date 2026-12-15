"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/components/Spinner";

export default function CancelOfferButton({ offerId }: { offerId: string }) {
  const supabase = createClient();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleCancel() {
    if (!window.confirm("取引をやめますか？オファーはキャンセルされます。")) return;
    setLoading(true);

    // 承諾待ち（pending）のときだけキャンセルできる
    const { data, error } = await supabase
      .from("trade_offers")
      .update({ status: "cancelled" })
      .eq("id", offerId)
      .eq("status", "pending")
      .select("id");

    if (error) {
      alert("キャンセルに失敗しました: " + error.message);
      setLoading(false);
      return;
    }

    if (!data || data.length === 0) {
      alert("すでに承諾または拒否されたため、キャンセルできませんでした。");
    }

    setLoading(false);
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleCancel}
      disabled={loading}
      className="flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-medium text-red-500 transition hover:border-red-300 hover:bg-red-100 disabled:opacity-50"
    >
      {loading && <Spinner color="gray" />}
      取引をやめる
    </button>
  );
}
