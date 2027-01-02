import type { SupabaseClient } from "@supabase/supabase-js";

// ===== レベルの決まり =====
// ・最初は、レベル1
// ・もらった評価が「3件」たまるごとに、レベルが1つ上がる（レベル2は3件、レベル3は6件…）
// ・ただし、評価の平均が「3」以上であることが条件。下回ると、レベル1に戻る
// ・レベルNのとき、匿名配送を、1日N回まで使える（日本時間の0時でリセット）
export const REVIEWS_PER_LEVEL = 3;
export const MIN_AVERAGE_RATING = 3;

export type LevelInfo = {
  level: number;
  reviewCount: number;
  average: number | null;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  // 次のレベルまで、あと何件の評価が必要か
  reviewsToNext: number;
  // 平均が足りなくて、レベルが上がれない状態か
  averageTooLow: boolean;
};

export function computeLevel(reviewCount: number, average: number | null) {
  if (average === null || average < MIN_AVERAGE_RATING) return 1;
  return 1 + Math.floor(reviewCount / REVIEWS_PER_LEVEL);
}

// 日本時間の「今日の0時」を、UTCの時刻（ISO文字列）で返す
export function jstDayStartISO(now: Date = new Date()): string {
  const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
  const jstNow = new Date(now.getTime() + JST_OFFSET_MS);
  const jstMidnightUtcMs = Date.UTC(jstNow.getUTCFullYear(), jstNow.getUTCMonth(), jstNow.getUTCDate()) - JST_OFFSET_MS;
  return new Date(jstMidnightUtcMs).toISOString();
}

// サーバー側（管理用のクライアント）で使う
export async function getLevelInfo(admin: SupabaseClient, userId: string): Promise<LevelInfo> {
  const { data: reviews } = await admin.from("reviews").select("rating").eq("reviewee_id", userId);
  const reviewCount = reviews?.length ?? 0;
  const average = reviewCount > 0 ? reviews!.reduce((s, r: any) => s + r.rating, 0) / reviewCount : null;
  const level = computeLevel(reviewCount, average);

  // 今日（日本時間）に、匿名配送のお支払いを済ませた回数
  const { count } = await admin
    .from("shipments")
    .select("id", { count: "exact", head: true })
    .eq("sender_id", userId)
    .eq("payment_status", "paid")
    .gte("paid_at", jstDayStartISO());
  const usedToday = count ?? 0;

  const averageTooLow = average !== null && average < MIN_AVERAGE_RATING;
  const reviewsToNext = REVIEWS_PER_LEVEL * level - reviewCount;

  return {
    level,
    reviewCount,
    average,
    dailyLimit: level,
    usedToday,
    remainingToday: Math.max(0, level - usedToday),
    reviewsToNext: Math.max(0, reviewsToNext),
    averageTooLow,
  };
}
