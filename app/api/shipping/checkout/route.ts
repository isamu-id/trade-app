import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";
import { calcFees, type ShippingSizeKey } from "@/lib/shipping/pricing";
import { getLevelInfo } from "@/lib/level";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return NextResponse.json({ error: "ログインしてください" }, { status: 401 });
    const myId = auth.user.id;

    const body = await req.json().catch(() => ({}));
    const offerId = String(body.offerId ?? "");
    const size = String(body.size ?? "") as ShippingSizeKey;

    // 料金は、必ずサーバー側で計算する（画面から送られた金額は使わない）
    const fees = calcFees(size);
    if (!offerId || !fees) {
      return NextResponse.json({ error: "サイズが正しくありません" }, { status: 400 });
    }

    const admin = createAdminClient();

    // 取引の確認
    const { data: offer } = await admin
      .from("trade_offers")
      .select("id, status, offerer_id, requesting_item:requesting_item_id(owner_id)")
      .eq("id", offerId)
      .single();
    if (!offer) return NextResponse.json({ error: "取引が見つかりません" }, { status: 404 });

    const requesting: any = Array.isArray(offer.requesting_item) ? offer.requesting_item[0] : offer.requesting_item;
    const ownerId: string | undefined = requesting?.owner_id;
    const isOfferer = offer.offerer_id === myId;
    const isOwner = ownerId === myId;
    if (!isOfferer && !isOwner) return NextResponse.json({ error: "権限がありません" }, { status: 403 });
    if (offer.status !== "accepted") {
      return NextResponse.json({ error: "取引が成立していません" }, { status: 400 });
    }
    const partnerId = isOfferer ? ownerId! : offer.offerer_id;

    // 住所の確認（2人とも登録済みであること）
    const { data: addrs } = await admin
      .from("shipping_addresses")
      .select("user_id")
      .in("user_id", [myId, partnerId]);
    const has = new Set((addrs ?? []).map((a) => a.user_id));
    if (!has.has(myId)) return NextResponse.json({ error: "先に、発送先の住所を登録してください" }, { status: 400 });
    if (!has.has(partnerId)) return NextResponse.json({ error: "相手が、発送先の住所を登録するまでお待ちください" }, { status: 400 });

    // すでに支払い済みなら、作り直さない
    const { data: existing } = await admin
      .from("shipments")
      .select("id, payment_status")
      .eq("offer_id", offerId)
      .eq("sender_id", myId)
      .maybeSingle();
    if (existing?.payment_status === "paid") {
      return NextResponse.json({ error: "すでに支払い済みです" }, { status: 400 });
    }

    // レベルに応じた、1日に使える回数の確認
    const levelInfo = await getLevelInfo(admin, myId);
    if (levelInfo.remainingToday <= 0) {
      return NextResponse.json(
        {
          error: `今日の匿名配送は、あなたのレベル（Lv.${levelInfo.level}）の上限、${levelInfo.dailyLimit}回に達しました。日本時間の0時をすぎると、また使えます。`,
        },
        { status: 403 }
      );
    }

    const row = {
      offer_id: offerId,
      sender_id: myId,
      recipient_id: partnerId,
      size,
      shipping_fee: fees.shippingFee,
      service_fee: fees.serviceFee,
      total: fees.total,
    };
    const { data: shipment, error: upsertError } = await admin
      .from("shipments")
      .upsert(row, { onConflict: "offer_id,sender_id" })
      .select("id")
      .single();
    if (upsertError || !shipment) {
      return NextResponse.json({ error: "保存できませんでした: " + (upsertError?.message ?? "") }, { status: 500 });
    }

    const origin = req.headers.get("origin") ?? new URL(req.url).origin;
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      // Googleでログインしているメールアドレスを、あらかじめ入れておく
      ...(auth.user.email ? { customer_email: auth.user.email } : {}),
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "jpy",
            unit_amount: fees.shippingFee,
            product_data: { name: `匿名配送の送料（${fees.label}）` },
          },
        },
        {
          quantity: 1,
          price_data: {
            currency: "jpy",
            unit_amount: fees.serviceFee,
            product_data: { name: "kaecco 手数料" },
          },
        },
      ],
      metadata: { shipment_id: shipment.id, offer_id: offerId },
      payment_intent_data: { metadata: { shipment_id: shipment.id, offer_id: offerId } },
      success_url: `${origin}/offers/${offerId}?paid=1`,
      cancel_url: `${origin}/offers/${offerId}`,
    });

    await admin.from("shipments").update({ stripe_session_id: session.id }).eq("id", shipment.id);

    return NextResponse.json({ url: session.url });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "エラーが発生しました" }, { status: 500 });
  }
}
