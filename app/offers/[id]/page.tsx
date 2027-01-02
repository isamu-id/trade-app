import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { notFound, redirect } from "next/navigation";
import OfferActions from "./offer-actions";
import OfferDecision from "./offer-decision";
import Chat from "./chat";
import MarkAsRead from "./mark-as-read";
import TradeFlow from "./trade-flow";
import { effectiveShippingType } from "@/lib/shipping/type";
import RefreshButton from "./refresh-button";
import CancelTradeButton from "./cancel-trade-button";
import AnonymousShipping from "./anonymous-shipping";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLevelInfo } from "@/lib/level";
import CelebrationGate from "@/components/CelebrationGate";
import OfferStatusWatcher from "./offer-status-watcher";
import TroubleManager from "./trouble-manager";
import ReturnCard, { type ReturnData, type ReturnShipment } from "./return-card";

export const dynamic = "force-dynamic";

export default async function OfferDetailPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { paid?: string };
}) {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/");

  const { data: offer } = await supabase
    .from("trade_offers")
    .select("*, offering_item:offering_item_id(id, title, images, owner_id, condition, description, shipping_type), requesting_item:requesting_item_id(id, title, images, owner_id, desired_items_text, shipping_type)")
    .eq("id", params.id)
    .single();

  if (!offer) notFound();

  const isOfferer = offer.offerer_id === auth.user.id;
  const isRequestedOwner = offer.requesting_item?.owner_id === auth.user.id;
  const partnerId = isOfferer ? offer.requesting_item?.owner_id : offer.offerer_id;

  // パートナーのプロフィールを取得
  const { data: partner } = await supabase
    .from("profiles")
    .select("id, username, avatar_url")
    .eq("id", partnerId)
    .single();

  const { data: myReview } = await supabase
    .from("reviews").select("id")
    .eq("offer_id", params.id)
    .eq("reviewer_id", auth.user.id)
    .maybeSingle();

  // お互いの評価がそろったか（相手の評価は、自分には見えない設定のことがあるので、サーバー側で数える）
  let reviewCount = myReview ? 1 : 0;
  if (offer.status === "completed") {
    try {
      const admin = createAdminClient();
      const { data: rows } = await admin.from("reviews").select("reviewer_id").eq("offer_id", params.id);
      reviewCount = new Set((rows ?? []).map((r) => r.reviewer_id)).size;
    } catch {
      // 数えられないときは、自分の分だけ
    }
  }
  const bothReviewed = reviewCount >= 2;

  const { data: messages } = await supabase
    .from("messages").select("*")
    .eq("offer_id", params.id)
    .order("created_at", { ascending: true });

  // 受けた側は、承諾するまでチャットを開かず、オファー内容の確認画面を表示する
  if (offer.status === "pending" && isRequestedOwner && !offer.discussion_started) {
    const { data: partnerReviews } = await supabase
      .from("reviews").select("rating").eq("reviewee_id", partnerId);
    const reviewCount = partnerReviews?.length ?? 0;
    const avg = reviewCount > 0
      ? partnerReviews!.reduce((sum, r) => sum + r.rating, 0) / reviewCount
      : null;

    const { data: partnerItems } = await supabase
      .from("items").select("id").eq("owner_id", partnerId);
    const partnerItemIds = partnerItems?.map((i) => i.id) ?? [];
    const { data: partnerOffers } = await supabase
      .from("trade_offers").select("id")
      .or(`offerer_id.eq.${partnerId}${partnerItemIds.length > 0 ? `,requesting_item_id.in.(${partnerItemIds.join(",")})` : ""}`);
    const partnerOfferIds = partnerOffers?.map((o) => o.id) ?? [];
    let troubleCount = 0;
    if (partnerOfferIds.length > 0) {
      const { count } = await supabase
        .from("chat_troubles")
        .select("*", { count: "exact", head: true })
        .in("offer_id", partnerOfferIds)
        .neq("reporter_id", partnerId);
      troubleCount = count ?? 0;
    }

    const theirs = offer.offering_item;
    const mine = offer.requesting_item;

    return (
      <main className="min-h-screen bg-white text-ink antialiased">
        <div className="mx-auto max-w-2xl px-5 py-6 sm:px-8">
          <Link href="/offers/received" className="mb-4 inline-flex items-center gap-1.5 text-sm text-subtle transition hover:text-gold-ink">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
            オファー一覧
          </Link>
          <h1 className="mb-1 text-xl font-semibold tracking-tight text-ink">オファーが届いています</h1>
          <p className="mb-5 text-sm text-subtle">内容を確認して、取引をはじめるか決めてください。</p>

          <div className="mb-4 flex items-stretch gap-2">
            <div className="flex-1 rounded-2xl border border-hairline p-3">
              <p className="mb-2 text-[10px] text-subtle">相手の商品</p>
              <div className="mb-2 h-24 overflow-hidden rounded-xl bg-neutral-100">
                {theirs?.images?.[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={theirs.images[0]} alt={theirs.title} className="h-full w-full object-contain" />
                ) : null}
              </div>
              <p className="text-xs font-medium text-ink">{theirs?.title ?? "—"}</p>
              {theirs?.condition && <p className="text-[11px] text-subtle">{theirs.condition}</p>}
            </div>
            <span className="flex items-center text-base text-gold-ink">⇄</span>
            <div className="flex-1 rounded-2xl border border-hairline p-3">
              <p className="mb-2 text-[10px] text-subtle">あなたの商品</p>
              <div className="mb-2 h-24 overflow-hidden rounded-xl bg-neutral-100">
                {mine?.images?.[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mine.images[0]} alt={mine.title} className="h-full w-full object-contain" />
                ) : null}
              </div>
              <p className="text-xs font-medium text-ink">{mine?.title ?? "—"}</p>
              {mine?.desired_items_text && (
                <p className="text-[11px] text-subtle">交換したい：{mine.desired_items_text}</p>
              )}
            </div>
          </div>

          {theirs?.description && (
            <div className="mb-4 rounded-2xl bg-neutral-50 px-4 py-3">
              <p className="mb-1 text-[11px] text-subtle">相手の商品の説明</p>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">{theirs.description}</p>
            </div>
          )}

          <Link
            href={`/profile/${partnerId}`}
            className="mb-4 flex items-center gap-3 rounded-2xl border border-hairline p-3 transition hover:bg-gold-soft"
          >
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-gold-soft text-sm font-medium text-gold-ink">
              {partner?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={partner.avatar_url} alt="" className="h-full w-full object-cover" />
              ) : (
                (partner?.username ?? "?").slice(0, 1).toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink">@{partner?.username ?? "不明"}</p>
              <p className="text-xs text-subtle">
                {avg !== null ? (
                  <><span style={{ color: "#f59e0b" }}>★</span> {avg.toFixed(1)}（{reviewCount}件）</>
                ) : (
                  "評価なし"
                )}
                <span className="mx-1.5">・</span>取引トラブル {troubleCount}件
              </p>
            </div>
            <span className="text-xs text-subtle">プロフィール ›</span>
          </Link>

          <div className="mb-4 rounded-xl border border-hairline bg-neutral-50 px-4 py-3 text-xs text-subtle">
            取引をはじめると、チャットが開いて話し合えます。承諾（取引の成立）は、話し合ったあとにできます。
          </div>

          <OfferDecision offerId={offer.id} />
          <OfferStatusWatcher offerId={offer.id} />
        </div>
      </main>
    );
  }

  // 匿名配送の状態（相手の住所の有無は、本人以外は読めないのでサーバー側で確認する）
  const shippingMode = effectiveShippingType(offer.offering_item?.shipping_type, offer.requesting_item?.shipping_type);
  let anon: {
    hasMyAddress: boolean;
    partnerHasAddress: boolean;
    myShipment: any;
    partnerPaid: boolean;
    anyPaid: boolean;
    level: { level: number; dailyLimit: number; usedToday: number; remainingToday: number };
  } | null = null;
  if (offer.status === "accepted" && partnerId) {
    try {
      const admin = createAdminClient();
      const { data: addrs } = await admin
        .from("shipping_addresses").select("user_id")
        .in("user_id", [auth.user.id, partnerId]);
      const { data: ships } = await admin
        .from("shipments")
        .select("sender_id, size, total, shipping_fee, service_fee, payment_status, status, qr_payload")
        .eq("offer_id", offer.id);
      const mine = ships?.find((x) => x.sender_id === auth.user.id) ?? null;
      const lv = await getLevelInfo(admin, auth.user.id);
      anon = {
        hasMyAddress: !!addrs?.some((a) => a.user_id === auth.user.id),
        partnerHasAddress: !!addrs?.some((a) => a.user_id === partnerId),
        myShipment: mine,
        partnerPaid: !!ships?.some((x) => x.sender_id === partnerId && x.payment_status === "paid"),
        anyPaid: !!ships?.some((x) => x.payment_status === "paid"),
        level: {
          level: lv.level,
          dailyLimit: lv.dailyLimit,
          usedToday: lv.usedToday,
          remainingToday: lv.remainingToday,
        },
      };
    } catch {
      anon = null; // 環境変数が未設定のときは、匿名配送のカードを出さない
    }
  }

  // 商品のトラブルによる返品の手続き（管理用の権限で読む）
  let returnData: ReturnData = null;
  let returnShipments: ReturnShipment[] = [];
  if (offer.status === "accepted" || offer.status === "cancelled") {
    try {
      const admin = createAdminClient();
      const { data: r } = await admin.from("trade_returns").select("*").eq("offer_id", offer.id).maybeSingle();
      if (r) {
        returnData = {
          id: r.id, status: r.status, reason: r.reason,
          claimantId: r.claimant_id, defendantId: r.defendant_id, totalFee: r.total_fee ?? null,
        };
        const { data: rss } = await admin.from("return_shipments").select("*").eq("return_id", r.id);
        returnShipments = (rss ?? []).map((x: any) => ({
          id: x.id, senderId: x.sender_id, recipientId: x.recipient_id, status: x.status,
          qrPayload: x.qr_payload ?? null, shippingFee: x.shipping_fee,
        }));
      }
    } catch {
      returnData = null; // 環境変数が未設定のときは、返品のカードを出さない
    }
  }
  const returnActive = !!returnData && ["requested", "disputed", "agreed", "paid"].includes(returnData.status);
  const myReceivedFlag = isOfferer ? !!offer.offerer_received : !!offer.requester_received;
  const canClaimReturn =
    offer.status === "accepted" && !!offer.offerer_shipped && !!offer.requester_shipped && !myReceivedFlag;

  const myItem = isOfferer ? offer.offering_item : offer.requesting_item;
  const theirItem = isOfferer ? offer.requesting_item : offer.offering_item;

  const statusLabel = {
    pending: "承諾待ち",
    accepted: "取引中",
    completed: "完了",
    cancelled: "キャンセル",
    rejected: "拒否",
  }[offer.status as string] ?? offer.status;

  const statusStyle = {
    pending: "bg-amber-50 text-amber-600 border-amber-200",
    accepted: "bg-gold-soft text-gold-ink border-gold/30",
    completed: "bg-green-50 text-green-600 border-green-200",
    cancelled: "bg-neutral-100 text-subtle border-hairline",
    rejected: "bg-neutral-100 text-subtle border-hairline",
  }[offer.status as string] ?? "bg-neutral-100 text-subtle";

  return (
    <main className="min-h-screen bg-white text-ink antialiased">
      <div className="mx-auto max-w-2xl px-5 py-6 sm:px-8">

        {/* ヘッダー */}
        <div className="mb-4 flex items-center justify-between">
          <Link href="/offers" className="inline-flex items-center gap-1.5 text-sm text-subtle transition hover:text-gold-ink">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
            オファー一覧
          </Link>
          {offer.status === "pending" && (isRequestedOwner || isOfferer) ? (
            <OfferActions
              offerId={offer.id}
              isReceiver={isRequestedOwner}
              myAccepted={isOfferer ? !!offer.offerer_accepted : !!offer.requester_accepted}
              otherAccepted={isOfferer ? !!offer.requester_accepted : !!offer.offerer_accepted}
              shippingMode={shippingMode}
            />
          ) : (
            <div className="flex items-center gap-2">
              <RefreshButton />
              {offer.status === "accepted" && !offer.offerer_shipped && !offer.requester_shipped ? (
                // 発送の前なら、タグの代わりに「取引をやめる」を出す（決済のあとなら、返金される）
                <CancelTradeButton
                  offerId={offer.id}
                  myPaid={anon?.myShipment?.payment_status === "paid"}
                  myRefund={anon?.myShipment?.payment_status === "paid" ? anon.myShipment.shipping_fee : 0}
                  myKept={anon?.myShipment?.payment_status === "paid" ? anon.myShipment.service_fee : 0}
                  partnerPaid={!!anon?.partnerPaid}
                />
              ) : (
                <span className={`rounded-full border px-3 py-1 text-xs font-medium ${statusStyle}`}>
                  {statusLabel}
                </span>
              )}
            </div>
          )}
        </div>

        {/* 商品情報カード */}
        <div className="mb-4 rounded-2xl border border-hairline bg-white p-4">
          <div className="flex items-center gap-3">
            <div className="flex flex-1 items-center gap-2.5 min-w-0">
              <div className="h-12 w-12 flex-shrink-0 overflow-hidden rounded-xl bg-neutral-100">
                {theirItem?.images?.[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={theirItem.images[0]} alt={theirItem.title} className="h-full w-full object-contain" />
                ) : <div className="h-full w-full bg-neutral-100" />}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-ink">{theirItem?.title ?? "—"}</p>
                <Link href={`/profile/${partnerId}`} className="text-[11px] text-gold-ink hover:underline">
                  @{partner?.username ?? "不明"}
                </Link>
              </div>
            </div>
            <span className="flex-shrink-0 text-base text-gold-ink">⇄</span>
            <div className="flex flex-1 flex-row-reverse items-center gap-2.5 min-w-0">
              <div className="h-12 w-12 flex-shrink-0 overflow-hidden rounded-xl bg-neutral-100">
                {myItem?.images?.[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={myItem.images[0]} alt={myItem.title} className="h-full w-full object-contain" />
                ) : <div className="h-full w-full bg-neutral-100" />}
              </div>
              <div className="min-w-0 text-right">
                <p className="truncate text-xs font-medium text-ink">{myItem?.title ?? "—"}</p>
                <p className="text-[11px] text-subtle">自分の商品</p>
              </div>
            </div>
          </div>
        </div>

        {offer.status === "pending" && (
          <div className="mb-4 rounded-xl border border-hairline bg-neutral-50 px-4 py-3 text-xs text-subtle">
            {offer.discussion_started
              ? isRequestedOwner
                ? "メッセージで話し合ってから、承諾するか決めてください。承諾すると取引が成立します。"
                : "相手と話し合えます。相手が承諾すると取引が成立します。"
              : "オファーを送りました。相手が取引をはじめると、チャットで話し合えます。"}
          </div>
        )}

        {/* 匿名配送 */}
        {offer.status === "accepted" && anon && shippingMode !== "standard" && (
          <AnonymousShipping
            offerId={offer.id}
            hasMyAddress={anon.hasMyAddress}
            partnerHasAddress={anon.partnerHasAddress}
            myShipment={anon.myShipment}
            partnerPaid={anon.partnerPaid}
            level={anon.level}
            justPaid={searchParams.paid === "1"}
            required={shippingMode === "anonymous"}
            iShipped={!!(isOfferer ? offer.offerer_shipped : offer.requester_shipped)}
          />
        )}

        {/* 取引フロー */}
        {offer.status === "accepted" && (
          <TradeFlow
            offerId={offer.id}
            isOfferer={isOfferer}
            offererShipped={offer.offerer_shipped ?? false}
            requesterShipped={offer.requester_shipped ?? false}
            offererReceived={offer.offerer_received ?? false}
            requesterReceived={offer.requester_received ?? false}
            anonymous={shippingMode === "anonymous"}
            returnActive={returnActive}
          />
        )}

        {/* 商品のトラブル・返品 */}
        {(offer.status === "accepted" || (offer.status === "cancelled" && returnData?.status === "completed")) && (
          <ReturnCard
            offerId={offer.id}
            myId={auth.user.id}
            canClaim={canClaimReturn}
            ret={returnData}
            shipments={returnShipments}
          />
        )}

        {offer.status === "completed" && (
          <TradeFlow
            offerId={offer.id}
            isOfferer={isOfferer}
            offererShipped={true}
            requesterShipped={true}
            offererReceived={true}
            requesterReceived={true}
            completed
            hasReviewed={!!myReview}
          />
        )}

        {offer.status === "completed" && (
          <CelebrationGate
            offerId={offer.id}
            bothReviewed={bothReviewed}
            waitingForPartner={!!myReview && !bothReviewed}
          />
        )}

        {/* 完了バナー */}
        {offer.status === "completed" && (
          <div className="mb-4 rounded-2xl bg-gold-soft px-4 py-4">
            <p className="text-sm font-medium text-gold-ink">🎉 取引が完了しました</p>
            <p className="mt-1 text-xs text-gold-ink/70">ありがとうございました！</p>
            <Link
              href={`/offers/${offer.id}/review`}
              className="mt-3 inline-block rounded-full bg-pink-100 px-4 py-2 text-xs font-medium text-pink-700 hover:bg-pink-200 transition"
            >
              相手を評価する →
            </Link>
          </div>
        )}

        {/* 拒否・キャンセル */}
        {(offer.status === "rejected" || offer.status === "cancelled") && (
          <div className="mb-4 rounded-2xl border border-hairline bg-neutral-50 px-4 py-3">
            <p className="text-sm text-subtle">
              {offer.status === "rejected" ? "このオファーは拒否されました" : "このオファーはキャンセルされました"}
            </p>
          </div>
        )}

        <OfferStatusWatcher offerId={offer.id} />
        <MarkAsRead offerId={offer.id} userId={auth.user.id} />

        {/* チャット + トラブル */}
        <Chat
          offerId={offer.id}
          currentUserId={auth.user.id}
          initialMessages={messages ?? []}
          offerStatus={offer.status}
          hasReviewed={!!myReview}
          canSend={offer.status !== "pending" || !!offer.discussion_started}
        />
      </div>
    </main>
  );
}
