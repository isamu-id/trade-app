import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";

export const runtime = "nodejs";

// 返品の送料の支払い（商品に問題があった側が、2つの返送の送料をまとめて支払う）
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
    const { data: ret } = await admin.from("trade_returns").select("*").eq("offer_id", offerId).maybeSingle();
    if (!ret) return NextResponse.json({ error: "返品の手続きがありません" }, { status: 404 });
    if (ret.defendant_id !== myId) return NextResponse.json({ error: "権限がありません" }, { status: 403 });
    if (ret.status !== "agreed") return NextResponse.json({ error: "いまは、お支払いできません" }, { status: 400 });

    const { data: shipments } = await admin.from("return_shipments").select("shipping_fee").eq("return_id", ret.id);
    const total = (shipments ?? []).reduce((s, r) => s + r.shipping_fee, 0);
    if (!shipments || shipments.length !== 2 || total <= 0) {
      return NextResponse.json({ error: "返品の送料を計算できませんでした" }, { status: 400 });
    }

    // 返送の荷物には、2人の住所が必要
    const { data: addrs } = await admin
      .from("shipping_addresses").select("user_id").in("user_id", [ret.claimant_id, ret.defendant_id]);
    const has = new Set((addrs ?? []).map((a) => a.user_id));
    if (!has.has(myId)) return NextResponse.json({ error: "先に、発送先の住所を登録してください（設定から登録できます）" }, { status: 400 });
    if (!has.has(ret.claimant_id)) return NextResponse.json({ error: "相手が、発送先の住所を登録するまでお待ちください" }, { status: 400 });

    const origin = req.headers.get("origin") ?? new URL(req.url).origin;
    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      ...(auth.user.email ? { customer_email: auth.user.email } : {}),
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "jpy",
            unit_amount: total,
            product_data: { name: "返品の送料（お互いの商品の返送分）" },
          },
        },
      ],
      metadata: { return_id: ret.id, offer_id: offerId, kind: "return_fee" },
      payment_intent_data: { metadata: { return_id: ret.id, offer_id: offerId, kind: "return_fee" } },
      success_url: `${origin}/offers/${offerId}?paid=1`,
      cancel_url: `${origin}/offers/${offerId}`,
    });
    return NextResponse.json({ url: session.url });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "エラーが発生しました" }, { status: 500 });
  }
}
