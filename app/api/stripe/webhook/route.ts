import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { issueShipment } from "@/lib/shipping/carrier";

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

  const shipmentId: string | undefined = session.metadata?.shipment_id;
  if (!shipmentId) return NextResponse.json({ received: true });

  const admin = createAdminClient();

  // ① 支払い済みにする（同じ連絡が2回来ても、同じ結果になる）
  await admin
    .from("shipments")
    .update({ payment_status: "paid", paid_at: new Date().toISOString() })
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
