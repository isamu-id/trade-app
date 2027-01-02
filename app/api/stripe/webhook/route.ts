import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { issueShipment } from "@/lib/shipping/carrier";
import { calcFees, type ShippingSizeKey } from "@/lib/shipping/pricing";
import { getStripe as stripeClient } from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = req.headers.get("stripe-signature");
  if (!secret || !signature) {
    return NextResponse.json({ error: "設定が足りません" }, { status: 400 });
  }

  // 署名の確認には、加工していない本文が必要
  const rawBody = await req.text();
  let event;
  try {
    event = getStripe().webhooks.constructEvent(rawBody, signature, secret);
  } catch {
    return NextResponse.json({ error: "署名が正しくありません" }, { status: 400 });
  }

  if (event.type !== "checkout.session.completed") {
    return NextResponse.json({ received: true });
  }

  const session: any = event.data.object;
  if (session.payment_status !== "paid") return NextResponse.json({ received: true });

  // 返品の送料のお支払い
  if (session.metadata?.kind === "return_fee" && session.metadata?.return_id) {
    const pi: string | null =
      typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
    return await applyReturnFee(createAdminClient(), session.metadata.return_id, pi, session.amount_total ?? 0);
  }

  const shipmentId: string | undefined = session.metadata?.shipment_id;
  if (!shipmentId) return NextResponse.json({ received: true });

  const admin = createAdminClient();
  const paymentIntentId: string | null =
    typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
  const amountTotal: number = session.amount_total ?? 0;

  // サイズ変更の差額のお支払い
  if (session.metadata?.kind === "size_change") {
    return await applySizeChange(admin, shipmentId, session.metadata.new_size, paymentIntentId, amountTotal);
  }

  // ① 支払い済みにする（同じ連絡が2回来ても、同じ結果になる）
  const { data: cur } = await admin.from("shipments").select("payment_intents").eq("id", shipmentId).single();
  const intents: any[] = Array.isArray(cur?.payment_intents) ? cur!.payment_intents : [];
  const nextIntents =
    paymentIntentId && !intents.some((p) => p.id === paymentIntentId)
      ? [...intents, { id: paymentIntentId, amount: amountTotal, refunded: 0 }]
      : intents;
  await admin
    .from("shipments")
    .update({ payment_status: "paid", paid_at: new Date().toISOString(), payment_intents: nextIntents })
    .eq("id", shipmentId)
    .eq("payment_status", "unpaid");

  const { data: me } = await admin.from("shipments").select("offer_id").eq("id", shipmentId).single();
  if (!me) return NextResponse.json({ received: true });

  // ② 2人とも支払い済みか確認する
  const { data: all } = await admin
    .from("shipments")
    .select("id, sender_id, recipient_id, size, payment_status, status")
    .eq("offer_id", me.offer_id);
  const paid = (all ?? []).filter((s) => s.payment_status === "paid");
  const bothPaid = (all ?? []).length === 2 && paid.length === 2;

  if (!bothPaid) {
    await admin.from("messages").insert({
      offer_id: me.offer_id,
      sender_id: null,
      content: "💳 送料のお支払いが1人分、完了しました。相手のお支払いが終わると、発送用のQRコードが表示されます。",
    });
    return NextResponse.json({ received: true });
  }

  // ③ 2人とも支払い済み → 発送用のQRコードを出す
  const toIssue = paid.filter((s) => s.status === "awaiting_payment");
  if (toIssue.length === 0) return NextResponse.json({ received: true });

  const ids = [...new Set(paid.flatMap((s) => [s.sender_id, s.recipient_id]))];
  const { data: addrs } = await admin
    .from("shipping_addresses")
    .select("user_id, full_name, postal_code, address, phone")
    .in("user_id", ids);
  const addrOf = (id: string) => {
    const a = addrs?.find((x) => x.user_id === id);
    return a
      ? { fullName: a.full_name, postalCode: a.postal_code, address: a.address, phone: a.phone }
      : { fullName: "", postalCode: "", address: "", phone: "" };
  };

  for (const s of toIssue) {
    const result = await issueShipment({
      shipmentId: s.id,
      sizeKey: s.size,
      sender: addrOf(s.sender_id),
      recipient: addrOf(s.recipient_id),
    });
    await admin
      .from("shipments")
      .update({
        status: "qr_issued",
        qr_payload: result.qrPayload,
        qr_issued_at: new Date().toISOString(),
      })
      .eq("id", s.id)
      .eq("status", "awaiting_payment");
  }

  await admin.from("messages").insert({
    offer_id: me.offer_id,
    sender_id: null,
    content: "📮 お互いのお支払いが完了しました。発送用のQRコードを表示しました。コンビニや営業所で、QRコードを使って発送してください。発送したら、「発送しました」ボタンを押してください。",
  });

  return NextResponse.json({ received: true });
}

// サイズ変更の差額が支払われたあとの処理（料金の更新、QRの出し直し）
async function applySizeChange(
  admin: ReturnType<typeof createAdminClient>,
  shipmentId: string,
  newSize: string,
  paymentIntentId: string | null,
  amount: number
) {
  const fees = calcFees(newSize as ShippingSizeKey);
  const { data: ship } = await admin
    .from("shipments")
    .select("id, offer_id, sender_id, recipient_id, status, qr_revision, payment_intents")
    .eq("id", shipmentId)
    .single();
  if (!fees || !ship) return NextResponse.json({ received: true });

  const intents: any[] = Array.isArray(ship.payment_intents) ? ship.payment_intents : [];
  // すでに処理した支払いなら、何もしない（同じ連絡が2回来た場合）
  if (paymentIntentId && intents.some((p) => p.id === paymentIntentId)) {
    return NextResponse.json({ received: true });
  }

  // 支払いの間に発送が済んでいたら、変更せず、この追加分を返金する
  const { data: offer } = await admin
    .from("trade_offers")
    .select("offerer_id, offerer_shipped, requester_shipped")
    .eq("id", ship.offer_id)
    .single();
  const shipped = offer
    ? offer.offerer_id === ship.sender_id ? offer.offerer_shipped : offer.requester_shipped
    : false;
  if (shipped) {
    if (paymentIntentId) await stripeClient().refunds.create({ payment_intent: paymentIntentId });
    return NextResponse.json({ received: true });
  }

  const nextIntents = paymentIntentId
    ? [...intents, { id: paymentIntentId, amount, refunded: 0 }]
    : intents;
  const revision = (ship.qr_revision ?? 0) + 1;
  const update: Record<string, any> = {
    size: newSize,
    shipping_fee: fees.shippingFee,
    service_fee: fees.serviceFee,
    total: fees.total,
    payment_intents: nextIntents,
  };

  let reissued = false;
  if (ship.status === "qr_issued") {
    const ids = [ship.sender_id, ship.recipient_id];
    const { data: addrs } = await admin
      .from("shipping_addresses")
      .select("user_id, full_name, postal_code, address, phone")
      .in("user_id", ids);
    const addrOf = (id: string) => {
      const a = addrs?.find((x) => x.user_id === id);
      return a
        ? { fullName: a.full_name, postalCode: a.postal_code, address: a.address, phone: a.phone }
        : { fullName: "", postalCode: "", address: "", phone: "" };
    };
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
    offer_id: ship.offer_id,
    sender_id: null,
    content: reissued
      ? "📮 発送サイズが変更されました。新しいQRコードを表示しました。"
      : "📮 発送サイズが変更されました。",
  });

  return NextResponse.json({ received: true });
}


// 返品の送料が支払われたら、返品用のQRコードを、お互いに出す
async function applyReturnFee(admin: any, returnId: string, paymentIntentId: string | null, amount: number) {
  const { data: ret } = await admin.from("trade_returns").select("*").eq("id", returnId).single();
  if (!ret || ret.status !== "agreed") return NextResponse.json({ received: true }); // 同じ連絡が2回来ても、1回だけ処理する

  const intents: any[] = Array.isArray(ret.payment_intents) ? ret.payment_intents : [];
  const nextIntents = paymentIntentId ? [...intents, { id: paymentIntentId, amount, refunded: 0 }] : intents;
  const { data: updated } = await admin
    .from("trade_returns")
    .update({ status: "paid", paid_at: new Date().toISOString(), payment_intents: nextIntents })
    .eq("id", returnId)
    .eq("status", "agreed")
    .select("id");
  if (!updated || updated.length === 0) return NextResponse.json({ received: true });

  const { data: rss } = await admin.from("return_shipments").select("*").eq("return_id", returnId);
  const ids = [...new Set((rss ?? []).flatMap((s: any) => [s.sender_id, s.recipient_id]))];
  const { data: addrs } = await admin
    .from("shipping_addresses")
    .select("user_id, full_name, postal_code, address, phone")
    .in("user_id", ids);
  const addrOf = (id: string) => {
    const a = addrs?.find((x: any) => x.user_id === id);
    return a
      ? { fullName: a.full_name, postalCode: a.postal_code, address: a.address, phone: a.phone }
      : { fullName: "", postalCode: "", address: "", phone: "" };
  };
  for (const rs of rss ?? []) {
    const result = await issueShipment({
      shipmentId: rs.id,
      sizeKey: rs.size,
      sender: addrOf(rs.sender_id),
      recipient: addrOf(rs.recipient_id),
    });
    await admin
      .from("return_shipments")
      .update({ status: "qr_issued", qr_payload: result.qrPayload })
      .eq("id", rs.id)
      .eq("status", "awaiting_payment");
  }

  await admin.from("messages").insert({
    offer_id: ret.offer_id,
    sender_id: null,
    content: "📮 返品の送料のお支払いが終わりました。返品用のQRコードを表示しました。受け取った商品を、QRコードを使って送り返してください。送ったら、「返送しました」ボタンを押してください。",
  });
  return NextResponse.json({ received: true });
}
