"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TradeCompleteCelebration from "@/components/TradeCompleteCelebration";
import { markCelebrated, wasCelebrated } from "@/lib/celebration";

// 取引画面で、お互いの評価がそろったときに、お祝いを1回だけ出す
export default function CelebrationGate({
  offerId,
  bothReviewed,
  waitingForPartner,
}: {
  offerId: string;
  bothReviewed: boolean;
  waitingForPartner: boolean; // 自分は評価ずみで、相手の評価を待っている
}) {
  const router = useRouter();
  const [show, setShow] = useState(false);

  // 相手の評価を待っているあいだは、10秒おきに画面を更新する
  useEffect(() => {
    if (!waitingForPartner) return;
    const timer = setInterval(() => router.refresh(), 10000);
    return () => clearInterval(timer);
  }, [waitingForPartner, router]);

  // お互いの評価がそろったら、1回だけお祝いを出す
  useEffect(() => {
    if (bothReviewed && !wasCelebrated(offerId)) {
      markCelebrated(offerId);
      setShow(true);
    }
  }, [bothReviewed, offerId]);

  if (!show) return null;
  return (
    <TradeCompleteCelebration
      onClose={() => setShow(false)}
      onGoHome={() => {
        setShow(false);
        router.push("/");
        router.refresh();
      }}
    />
  );
}
