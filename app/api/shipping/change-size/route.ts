import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";
import { calcFees, type ShippingSizeKey } from "@/lib/shipping/pricing";
import { issueShipment } from "@/lib/shipping/carrier";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return NextResponse.json({ error: "ログインしてください" }, { status: 401 });
    const myId = auth.user.id;

    const body = await req.json().catch(() => ({}));
    const offerId = String(body.offerId ?? "");
    const newSize = String(body.size ?? "") as ShippingSizeKey;
    const fees = calcFees(newSize);
    if (!offerId || !fees) return NextResponse.json({ error: "サイズが正しくありません" }, { status: 400 });

    const admin = createAdminClient();

    const { data: ship } = await admin
      .from("shipments")
      .select("*")
      .eq("offer_id", offerId)
      .eq("sender_id", myId)
      .maybeSingle();
    if (!ship || ship.payment_status !== "paid") {
      return NextResponse.json({ error: "お支払いが済んでいません" }, { status: 400 });
    }

    // 発送のあとは、変更できない
    const { data: offer } = await admin
      .from("trade_offers")
      .select("status, offerer_id, offerer_shipped, requester_shipped")
      .eq("id", offerId)
      .single();
    if (!offer || offer.status !== "accepted") {
      return NextResponse.json({ error: "取引中ではありません" }, { status: 400 });
    }
    const shipped = offer.offerer_id === myId ? offer.offerer_shipped : offer.requester_shipped;
    if (shipped) return NextResponse.json({ error: "発送のあとは、サイズを変更できません" }, { status: 400 });

    const diff = fees.total - ship.total;
    if (diff === 0) return NextResponse.json({ error: "いまと同じサイズです" }, { status: 400 });

    // 大きいサイズ：差額を、追加で支払ってもらう（支払いが終わったら、Webhookで変更を反映する）
    if (diff > 0) {
      const origin = req.headers.get("origin") ?? new URL(req.url).origin;
      const session = await getStripe().checkout.sessions.create({
        mode: "payment",
        ...(auth.user.email ? { customer_email: auth.user.email } : {}),
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "jpy",
              unit_amount: diff,
              product_data: { name: `発送サイズ変更の差額（${fees.label}）` },
            },
          },
        ],
        metadata: { shipment_id: ship.id, offer_id: offerId, kind: "size_change", new_size: newSize },
        payment_intent_data: { metadata: { shipment_id: ship.id, offer_id: offerId, kind: "size_change" } },
        success_url: `${origin}/offers/${offerId}?paid=1`,
        cancel_url: `${origin}/offers/${offerId}`,
      });
      return NextResponse.json({ url: session.url });
    }

    // 小さいサイズ：差額を一部返金する（新しい支払いから順に）
    let need = -diff;
    const intents: any[] = Array.isArray(ship.payment_intents) ? ship.payment_intents : [];
    const refundable = intents.reduce((s, p) => s + (p.amount - (p.refunded ?? 0)), 0);
    if (refundable < need) {
      return NextResponse.json({ error: "返金できませんでした。お手数ですが、お問い合わせください" }, { status: 400 });
    }
    const stripe = getStripe();
    const updated = [...intents];
    for (let i = updated.length - 1; i >= 0 && need > 0; i--) {
      const room = updated[i].amount - (updated[i].refunded ?? 0);
      const part = Math.min(room, need);
      if (part <= 0) continue;
      await stripe.refunds.create({ payment_intent: updated[i].id, amount: part });
      updated[i] = { ...updated[i], refunded: (updated[i].refunded ?? 0) + part };
      need -= part;
    }

    const update: Record<string, any> = {
      size: newSize,
      shipping_fee: fees.shippingFee,
      service_fee: fees.serviceFee,
      total: fees.total,
      payment_intents: updated,
    };
    let reissued = false;
    if (ship.status === "qr_issued") {
      const { data: addrs } = await admin
        .from("shipping_addresses")
        .select("user_id, full_name, postal_code, address, phone")
        .in("user_id", [ship.sender_id, ship.recipient_id]);
      const addrOf = (id: string) => {
        const a = addrs?.find((x) => x.user_id === id);
        return a
          ? { fullName: a.full_name, postalCode: a.postal_code, address: a.address, phone: a.phone }
          : { fullName: "", postalCode: "", address: "", phone: "" };
      };
      const revision = (ship.qr_revision ?? 0) + 1;
      const result = await issueShipment({
        shipmentId: ship.id,
        revision,
        sizeKey: newSize,
        sender: addrOf(ship.sender_id),
        recipient: addrOf(ship.recipient_id),
      });
      update.qr_payload = result.qrPayload;
      update.qr_issued_at = new Date().toISOString();
      update.qr_revision = revision;
      reissued = true;
    }
    await admin.from("shipments").update(update).eq("id", ship.id);

    await admin.from("messages").insert({
      offer_id: offerId,
      sender_id: null,
      content: reissued
        ? "📮 発送サイズが変更されました。新しいQRコードを表示しました。"
        : "📮 発送サイズが変更されました。",
    });

    return NextResponse.json({ ok: true, refunded: -diff });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "エラーが発生しました" }, { status: 500 });
  }
}
