import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import ThemeColorForm from "./theme-color-form";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLevelInfo, REVIEWS_PER_LEVEL, MIN_AVERAGE_RATING, type LevelInfo } from "@/lib/level";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/");

  const { data: profile } = await supabase
    .from("profiles")
    .select("theme_color, theme_text")
    .eq("id", auth.user.id)
    .maybeSingle();

  let lv: LevelInfo | null = null;
  try {
    lv = await getLevelInfo(createAdminClient(), auth.user.id);
  } catch {
    lv = null; // 環境変数が未設定のときは、レベルを出さない
  }

  return (
    <main className="min-h-screen bg-white text-ink antialiased">
      <div className="mx-auto max-w-2xl px-5 py-8 sm:px-8">
        <Link
          href="/"
          className="-ml-1 mb-6 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-subtle transition hover:bg-gold-soft hover:text-gold-ink"
        >
          ← トップに戻る
        </Link>
        <h1 className="mb-6 text-2xl font-semibold tracking-tight text-ink">設定</h1>

        {lv && (
          <div className="mb-4 rounded-2xl border border-hairline px-4 py-4">
            <div className="flex items-baseline justify-between">
              <p className="text-sm font-medium text-ink">あなたのレベル</p>
              <p className="text-lg font-semibold text-gold-ink">Lv.{lv.level}</p>
            </div>
            <p className="mt-1 text-xs text-subtle">
              匿名配送は、1日{lv.dailyLimit}回まで使えます（今日：{lv.usedToday} / {lv.dailyLimit}回）
            </p>
            <p className="mt-2 text-xs leading-relaxed text-subtle">
              {lv.averageTooLow
                ? `評価の平均が${MIN_AVERAGE_RATING}を下回っているため、レベルが上がりません。平均${MIN_AVERAGE_RATING}以上になると、評価の数に応じてレベルが上がります。`
                : `評価の平均が${MIN_AVERAGE_RATING}以上のまま、あと${lv.reviewsToNext}件の評価をもらうと、Lv.${lv.level + 1}になります。（いまの評価：${lv.reviewCount}件${lv.average !== null ? `、平均${lv.average.toFixed(1)}` : ""}）`}
            </p>
            <p className="mt-1 text-[11px] text-subtle">評価{REVIEWS_PER_LEVEL}件ごとに、レベルが1つ上がります。回数は、日本時間の0時にリセットされます。</p>
          </div>
        )}

        <Link
          href="/settings/address"
          className="mb-8 flex items-center justify-between rounded-2xl border border-hairline px-4 py-4 transition hover:bg-gold-soft"
        >
          <div>
            <p className="text-sm font-medium text-ink">発送先の住所</p>
            <p className="mt-0.5 text-xs text-subtle">匿名配送で荷物を受け取る住所を登録します</p>
          </div>
          <span className="text-subtle" aria-hidden="true">›</span>
        </Link>
        <ThemeColorForm
          userId={auth.user.id}
          remoteColor={profile?.theme_color ?? null}
          remoteText={profile?.theme_text ?? null}
        />
      </div>
    </main>
  );
}
