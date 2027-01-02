import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";

export const runtime = "nodejs";

type Intent = { id: string; amount: number; refunded?: number };

const netPaid = (intents: Intent[]) => intents.reduce((s, p) => s + (p.amount - (p.refunded ?? 0)), 0);

// 取引をやめる（決済のあとでも、発送の前なら、やめられる）
// 返金のルール：
//   ・相手のお支払い：全額を返金する
//   ・やめた人のお支払い：送料を返金し、kaecco の手数料は返さない
export async function POST(req: Request) {
  try {
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return NextResponse.json({ error: "ログインしてください" }, { status: 401 });
    const myId = auth.user.id;

    const body = await req.json().catch(() => ({}));
    const offerId = String(body.offerId ?? "");
    if (!offerId) return NextResponse.json({ error: "取引が見つかりません" }, { status: 400 });

    const admin = createAdminClient();

    const { data: offer } = await admin
      .from("trade_offers")
      .select(
        "id, status, offerer_id, offering_item_id, requesting_item_id, offerer_shipped, requester_shipped, requesting_item:requesting_item_id(owner_id, title)"
      )
      .eq("id", offerId)
      .single();
    if (!offer) return NextResponse.json({ error: "取引が見つかりません" }, { status: 404 });

    const requesting: any = Array.isArray(offer.requesting_item) ? offer.requesting_item[0] : offer.requesting_item;
    const ownerId: string | undefined = requesting?.owner_id;
    const isOfferer = offer.offerer_id === myId;
    const isOwner = ownerId === myId;
    if (!isOfferer && !isOwner) return NextResponse.json({ error: "権限がありません" }, { status: 403 });
    const partnerId = isOfferer ? ownerId! : offer.offerer_id;

    if (offer.status !== "accepted") {
      return NextResponse.json({ error: "取引中ではありません" }, { status: 400 });
    }
    if (offer.offerer_shipped || offer.requester_shipped) {
      return NextResponse.json(
        { error: "どちらかが発送したあとは、取引をやめることができません。お問い合わせから、ご相談ください。" },
        { status: 400 }
      );
    }

    const { data: ships } = await admin.from("shipments").select("*").eq("offer_id", offerId);

    // ① 返金する（途中で失敗しても、もう一度押せば、残りだけ返金される）
    const stripe = getStripe();
    let refundedToMe = 0;
    let refundedToPartner = 0;
    let keptFee = 0;

    for (const ship of ships ?? []) {
      if (ship.payment_status !== "paid") continue;
      const isMine = ship.sender_id === myId;
      const intents: Intent[] = Array.isArray(ship.payment_intents) ? ship.payment_intents : [];
      const updated = [...intents];

      // 返す金額：相手は全額、自分は手数料を引いた分
      const keep = isMine ? ship.service_fee : 0;
      let need = Math.max(0, netPaid(updated) - keep);
      const refundTotal = need;

      for (let i = 0; i < updated.length && need > 0; i++) {
        const room = updated[i].amount - (updated[i].refunded ?? 0);
        const part = Math.min(room, need);
        if (part <= 0) continue;
        await stripe.refunds.create({ payment_intent: updated[i].id, amount: part });
        updated[i] = { ...updated[i], refunded: (updated[i].refunded ?? 0) + part };
        need -= part;
        // 1件ごとに記録する（途中で止まっても、返金ずみの分が残る）
        await admin.from("shipments").update({ payment_intents: updated }).eq("id", ship.id);
      }

      if (isMine) {
        refundedToMe += refundTotal;
        keptFee += keep;
      } else {
        refundedToPartner += refundTotal;
      }
    }

    // ② 発送の記録を閉じて、QRコードを使えなくする
    for (const ship of ships ?? []) {
      await admin
        .from("shipments")
        .update({
          payment_status: ship.payment_status === "paid" ? "refunded" : ship.payment_status,
          status: "cancelled",
          qr_payload: null,
        })
        .eq("id", ship.id);
    }

    // ③ 取引を中止して、商品をもとに戻す
    const hiddenColumn = isOfferer ? "offerer_hidden" : "requester_hidden";
    await admin
      .from("trade_offers")
      .update({ status: "cancelled", [hiddenColumn]: true })
      .eq("id", offerId);

    await admin
      .from("items")
      .update({ status: "available" })
      .in("id", [offer.offering_item_id, offer.requesting_item_id])
      .eq("status", "traded");

    // ④ チャットと、お知らせ
    await admin.from("messages").insert({ offer_id: offerId, sender_id: null, content: "取引が終了されました。" });
    if (refundedToMe + refundedToPartner > 0 || (ships ?? []).some((s) => s.payment_status === "paid")) {
      await admin.from("messages").insert({
        offer_id: offerId,
        sender_id: null,
        content: "💳 お支払いの返金の手続きをしました。カード会社によっては、お金が戻るまで、数日かかることがあります。",
      });
    }

    const partnerPaidSomething = refundedToPartner > 0;
    await admin.from("notifications").insert({
      user_id: partnerId,
      title: "取引中の商品がキャンセルされました",
      body:
        `取引中の商品がキャンセルされました。「${requesting?.title ?? ""}」の取引が、相手によってキャンセルされました。` +
        (partnerPaidSomething ? "お支払いずみの金額は、全額返金されます。" : ""),
      offer_id: offerId,
    });

    return NextResponse.json({ ok: true, refundedToMe, refundedToPartner, keptFee });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "エラーが発生しました" }, { status: 500 });
  }
}
