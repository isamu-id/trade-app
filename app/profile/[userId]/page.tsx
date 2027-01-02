import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import TroubleToggle from "./trouble-toggle";
import TroubleReportedToggle from "./trouble-reported-toggle";
import ProfileEditForm from "./profile-edit-form";
import LevelBadge from "@/components/LevelBadge";
import { createAdminClient } from "@/lib/supabase/admin";
import { computeLevel, getLevelInfo, MIN_AVERAGE_RATING, type LevelInfo } from "@/lib/level";

export const dynamic = "force-dynamic";

function StarBar({ count, total, label }: { count: number; total: number; label: number }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <span className="w-3 text-xs text-subtle">{label}</span>
      <div className="flex-1 h-1.5 rounded-full bg-hairline overflow-hidden">
        <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-5 text-right text-xs text-subtle">{count}</span>
    </div>
  );
}

export default async function ProfilePage({ params }: { params: { userId: string } }) {
  const supabase = createClient();

  const { data: authData } = await supabase.auth.getUser();
  const currentUserId = authData.user?.id ?? null;
  const isOwnProfile = currentUserId === params.userId;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, bio, avatar_url, interests, x_id, instagram_id, created_at")
    .eq("id", params.userId)
    .single();

  if (!profile) notFound();

  const { data: reviews } = await supabase
    .from("reviews")
    .select("id, rating, comment, has_trouble, trouble_reason, created_at, reviewer:reviewer_id(username)")
    .eq("reviewee_id", params.userId)
    .order("created_at", { ascending: false });
  const { data: items } = await supabase
    .from("items")
    .select("id, title, images, category")
    .eq("owner_id", params.userId)
    .eq("status", "available")
    .order("created_at", { ascending: false })
    .limit(6);

  const totalReviews = reviews?.length ?? 0;
  const avgRating = totalReviews > 0
    ? (reviews!.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(1)
    : null;
  const level = computeLevel(totalReviews, avgRating ? Number(avgRating) : null);
  // 「あと何件でレベルアップ」や、今日の使用回数は、本人にだけ見せる
  let ownLevel: LevelInfo | null = null;
  if (isOwnProfile) {
    try {
      ownLevel = await getLevelInfo(createAdminClient(), params.userId);
    } catch {
      ownLevel = null;
    }
  }
  const starCounts = [5, 4, 3, 2, 1].map((s) => ({
    star: s,
    count: reviews?.filter((r) => r.rating === s).length ?? 0,
  }));

  // このユーザーが関わる取引のoffer_idを取得
  const userItemIds = (await supabase.from("items").select("id").eq("owner_id", params.userId)).data?.map((i) => i.id) ?? [];
  const userOfferIds = (await supabase
    .from("trade_offers")
    .select("id")
    .or(`offerer_id.eq.${params.userId},requesting_item_id.in.(${userItemIds.length > 0 ? userItemIds.join(",") : "00000000-0000-0000-0000-000000000000"})`)
  ).data?.map((o) => o.id) ?? [];

  // 自分が報告されたトラブル（赤）
  const { data: troublesAgainst } = await supabase
    .from("chat_troubles")
    .select("id, reason, resolved, created_at, reporter:reporter_id(username)")
    .in("offer_id", userOfferIds.length > 0 ? userOfferIds : ["00000000-0000-0000-0000-000000000000"])
    .neq("reporter_id", params.userId)
    .order("created_at", { ascending: false });

  // 自分が報告したトラブル（緑）- 相手の情報も取得
  const { data: troublesReported } = await supabase
    .from("chat_troubles")
    .select(`
      id, reason, resolved, created_at,
      offer:offer_id(
        offerer_id,
        offerer:offerer_id(id, username),
        requesting_item:requesting_item_id(owner:owner_id(id, username))
      )
    `)
    .in("offer_id", userOfferIds.length > 0 ? userOfferIds : ["00000000-0000-0000-0000-000000000000"])
    .eq("reporter_id", params.userId)
    .order("created_at", { ascending: false });

  const troubleCount = troublesAgainst?.length ?? 0;
  const reportedCount = troublesReported?.length ?? 0;

  const joinYear = new Date(profile.created_at).getFullYear();
  const joinMonth = new Date(profile.created_at).getMonth() + 1;

  return (
    <main className="min-h-screen bg-white text-ink antialiased">
      <div className="mx-auto max-w-2xl px-5 py-8 sm:px-8">
        <Link href="/" className="-ml-1 mb-6 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-subtle transition hover:bg-gold-soft hover:text-gold-ink">
          ← トップに戻る
        </Link>

        {/* プロフィールカード（新規独立） */}
        <div className="mb-4 rounded-2xl border border-hairline bg-white p-5">
          <div className="flex items-center gap-4 mb-4">
            <div className="h-16 w-16 flex-shrink-0 overflow-hidden rounded-full border border-hairline bg-gold-soft">
              {profile.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.avatar_url} alt={profile.username ?? ""} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xl font-medium text-gold-ink">
                  {profile.username?.[0]?.toUpperCase() ?? "?"}
                </div>
              )}
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-base font-medium text-ink">{profile.username}</p>
                <LevelBadge level={level} />
              </div>
              <p className="text-xs text-subtle">{joinYear}年{joinMonth}月から利用</p>
            </div>
          </div>

          {ownLevel && (
            <div className="mb-4 rounded-xl bg-neutral-50 px-3 py-2.5 text-xs leading-relaxed text-subtle">
              匿名配送は、1日{ownLevel.dailyLimit}回まで使えます（今日：{ownLevel.usedToday} / {ownLevel.dailyLimit}回）。
              <br />
              {ownLevel.averageTooLow
                ? `評価の平均が${MIN_AVERAGE_RATING}を下回っているため、レベルが上がりません。`
                : `評価の平均が${MIN_AVERAGE_RATING}以上のまま、あと${ownLevel.reviewsToNext}件の評価で、Lv.${ownLevel.level + 1}になります。`}
            </div>
          )}

          {/* 自己紹介 */}
          {profile.bio ? (
            <p className="mb-4 text-sm leading-relaxed text-subtle">{profile.bio}</p>
          ) : isOwnProfile ? (
            <p className="mb-4 text-sm italic text-neutral-300">自己紹介を追加しましょう</p>
          ) : null}

          {/* SNSリンク */}
          {(profile.x_id || profile.instagram_id) && (
            <div className="mb-4 flex flex-wrap gap-2">
              {profile.x_id && (
                <a
                  href={`https://x.com/${profile.x_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-hairline px-3 py-1.5 text-xs text-ink transition hover:border-neutral-400 hover:bg-neutral-50"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.737-8.835L1.254 2.25H8.08l4.253 5.622 5.911-5.622Zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                  </svg>
                  @{profile.x_id}
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-subtle" aria-hidden="true">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
                  </svg>
                </a>
              )}
              {profile.instagram_id && (
                <a
                  href={`https://instagram.com/${profile.instagram_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-hairline px-3 py-1.5 text-xs text-ink transition hover:border-pink-300 hover:bg-pink-50"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <defs>
                      <linearGradient id="ig-profile" x1="0%" y1="100%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#f09433"/>
                        <stop offset="50%" stopColor="#dc2743"/>
                        <stop offset="100%" stopColor="#bc1888"/>
                      </linearGradient>
                    </defs>
                    <rect x="2" y="2" width="20" height="20" rx="5" fill="url(#ig-profile)"/>
                    <circle cx="12" cy="12" r="4.5" stroke="#fff" strokeWidth="1.5"/>
                    <circle cx="17.5" cy="6.5" r="1" fill="#fff"/>
                  </svg>
                  @{profile.instagram_id}
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-subtle" aria-hidden="true">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
                  </svg>
                </a>
              )}
            </div>
          )}

          {/* 興味のあるジャンル */}
          {(profile.interests ?? []).length > 0 && (
            <div className="mb-4">
              <p className="mb-2 text-xs text-subtle">興味のあるジャンル</p>
              <div className="flex flex-wrap gap-1.5">
                {(profile.interests ?? []).map((genre: string) => (
                  <span key={genre} className="rounded-full border border-gold/30 bg-gold-soft px-3 py-1 text-xs text-gold-ink">
                    {genre}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* 自分のプロフィールのみ編集ボタンを表示 */}
          {isOwnProfile && (
            <ProfileEditForm
              userId={profile.id}
              initialUsername={profile.username ?? ""}
              initialBio={profile.bio ?? null}
              initialAvatarUrl={profile.avatar_url ?? null}
              initialInterests={profile.interests ?? []}
              initialXId={profile.x_id ?? null}
              initialInstagramId={profile.instagram_id ?? null}
            />
          )}
        </div>

        {/* 評価カード */}
        <div className="mb-4 rounded-2xl border border-hairline bg-white p-5">
          <p className="text-sm font-medium text-ink mb-3">{totalReviews}回取引</p>

          {/* 2カラムのメトリクス */}
          <div className="grid grid-cols-2 gap-2">
            {/* 左: 総合評価 + 星分布バー */}
            <div className="rounded-xl bg-neutral-50 p-3">
              <p className="text-2xl font-medium text-ink leading-none text-center">{avgRating ?? "—"}</p>
              <p className="text-amber-400 text-sm mt-1 text-center">
                {avgRating ? "★".repeat(Math.round(Number(avgRating))) + "☆".repeat(5 - Math.round(Number(avgRating))) : "☆☆☆☆☆"}
              </p>
              <p className="text-xs text-subtle mt-1 mb-3 text-center">総合評価</p>
              {totalReviews > 0 && (
                <div className="flex flex-col gap-1">
                  {starCounts.map(({ star, count }) => (
                    <StarBar key={star} label={star} count={count} total={totalReviews} />
                  ))}
                </div>
              )}
            </div>
            {/* 右: 取引回数 + トラブル */}
            <div className="rounded-xl bg-neutral-50 p-3 text-center">
              <p className="text-2xl font-medium text-ink leading-none">{totalReviews}</p>
              <p className="text-xs text-subtle mt-1 mb-2">取引回数</p>
              <div className="border-t border-hairline pt-2 flex flex-col gap-1.5">
                <TroubleToggle
                  count={troubleCount}
                  troubles={troublesAgainst ?? []}
                />
                <TroubleReportedToggle
                  count={reportedCount}
                  troubles={(troublesReported ?? []) as any}
                  reporterId={params.userId}
                />
              </div>
            </div>
          </div>
        </div>

        {/* 評価一覧 */}
        <div className="mb-4 rounded-2xl border border-hairline bg-white p-5">
          <p className="text-sm font-medium text-ink mb-3">もらった評価（{totalReviews}件）</p>
          {totalReviews === 0 && (
            <div className="py-8 text-center">
              <p className="text-sm text-subtle">まだ評価がありません</p>
            </div>
          )}
          <div className="divide-y divide-hairline">
            {reviews?.map((review) => (
              <div key={review.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex justify-between items-start mb-2">
                  <span className="text-xs text-subtle">@{Array.isArray(review.reviewer) ? review.reviewer[0]?.username : (review.reviewer as any)?.username}</span>
                  <span className="text-amber-400 text-sm">
                    {"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}
                  </span>
                </div>
                {review.comment && (
                  <p className="text-sm text-ink mb-2">{review.comment}</p>
                )}
                {review.has_trouble && review.trouble_reason && (
                  <div className="rounded-lg bg-red-50 border border-red-100 px-3 py-2 mb-2">
                    <p className="text-xs font-medium text-red-500 mb-0.5">トラブルあり</p>
                    <p className="text-xs text-red-500">{review.trouble_reason}</p>
                  </div>
                )}
                <p className="text-xs text-subtle">
                  {new Date(review.created_at).toLocaleDateString("ja-JP", { year: "numeric", month: "long" })}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* 出品中の商品（評価一覧の下） */}
        {(items?.length ?? 0) > 0 && (
          <div className="rounded-2xl border border-hairline bg-white p-5">
            <p className="text-sm font-medium text-ink mb-3">出品中の商品（{items!.length}件）</p>
            <div className="grid grid-cols-3 gap-2">
              {items!.map((item) => (
                <Link key={item.id} href={`/items/${item.id}`} className="group">
                  <div className="aspect-square rounded-xl overflow-hidden bg-neutral-100 mb-1">
                    {item.images?.[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.images[0]} alt={item.title} className="h-full w-full object-cover group-hover:scale-105 transition duration-300" />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-xs text-subtle">画像なし</div>
                    )}
                  </div>
                  <p className="text-xs text-ink truncate">{item.title}</p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
