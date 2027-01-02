import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { calcFees } from "@/lib/shipping/pricing";

export const runtime = "nodejs";

// 商品にトラブルがあったときの、返品の手続き（申告・同意・返送・受け取り）
const DEFAULT_RETURN_SIZE = "s80"; // 元の発送の記録がないとき（一般配送の取引など）の大きさ
const ACTIVE = ["requested", "disputed", "agreed", "paid"];

type Action = "claim" | "withdraw" | "agree" | "disagree" | "ship" | "receive";

export async function POST(req: Request) {
  try {
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return NextResponse.json({ error: "ログインしてください" }, { status: 401 });
    const myId = auth.user.id;

    const body = await req.json().catch(() => ({}));
    const offerId = String(body.offerId ?? "");
    const action = String(body.action ?? "") as Action;
    const reason = String(body.reason ?? "").trim();
    if (!offerId) return NextResponse.json({ error: "取引が見つかりません" }, { status: 400 });

    const admin = createAdminClient();

    const { data: offer } = await admin
      .from("trade_offers")
      .select(
        "id, status, offerer_id, offering_item_id, requesting_item_id, offerer_shipped, requester_shipped, offerer_received, requester_received, requesting_item:requesting_item_id(owner_id, title)"
      )
      .eq("id", offerId)
      .single();
    if (!offer) return NextResponse.json({ error: "取引が見つかりません" }, { status: 404 });

    const requesting: any = Array.isArray(offer.requesting_item) ? offer.requesting_item[0] : offer.requesting_item;
    const ownerId: string | undefined = requesting?.owner_id;
    const isOfferer = offer.offerer_id === myId;
    if (!isOfferer && ownerId !== myId) return NextResponse.json({ error: "権限がありません" }, { status: 403 });
    const partnerId = isOfferer ? ownerId! : offer.offerer_id;

    const say = (content: string) => admin.from("messages").insert({ offer_id: offerId, sender_id: null, content });
    const notify = (userId: string, title: string, text: string) =>
      admin.from("notifications").insert({ user_id: userId, title, body: text, offer_id: offerId });

    const { data: ret } = await admin.from("trade_returns").select("*").eq("offer_id", offerId).maybeSingle();

    // ---------- 申告する ----------
    if (action === "claim") {
      if (offer.status !== "accepted") return NextResponse.json({ error: "取引中ではありません" }, { status: 400 });
      if (!offer.offerer_shipped || !offer.requester_shipped) {
        return NextResponse.json({ error: "お互いの発送が終わってから、申告できます" }, { status: 400 });
      }
      const myReceived = isOfferer ? offer.offerer_received : offer.requester_received;
      if (myReceived) return NextResponse.json({ error: "「受け取りました」を押したあとは、申告できません" }, { status: 400 });
      if (ret && ACTIVE.includes(ret.status)) {
        return NextResponse.json({ error: "すでに、返品の手続き中です" }, { status: 400 });
      }
      if (ret?.status === "completed") return NextResponse.json({ error: "この取引は、返品が終わっています" }, { status: 400 });
      if (reason.length < 5) return NextResponse.json({ error: "どんなトラブルか、5文字以上で書いてください" }, { status: 400 });
      if (reason.length > 1000) return NextResponse.json({ error: "1000文字以内で書いてください" }, { status: 400 });

      if (ret) {
        // 取り下げたあとの、やり直し
        await admin.from("return_shipments").delete().eq("return_id", ret.id);
        await admin
          .from("trade_returns")
          .update({
            claimant_id: myId, defendant_id: partnerId, reason, status: "requested",
            total_fee: null, payment_intents: [], paid_at: null,
          })
          .eq("id", ret.id);
      } else {
        const { error } = await admin
          .from("trade_returns")
          .insert({ offer_id: offerId, claimant_id: myId, defendant_id: partnerId, reason });
        if (error) return NextResponse.json({ error: "申告できませんでした" }, { status: 500 });
      }
      await say("🚨 商品のトラブルが申告されました。相手が同意すると、お互いに相手の商品を返品して、交換をキャンセルします。");
      await notify(partnerId, "商品のトラブルが申告されました", "取引中の商品について、トラブルが申告されました。取引の画面で、内容を確認して、返事をしてください。");
      return NextResponse.json({ ok: true });
    }

    if (!ret) return NextResponse.json({ error: "返品の手続きがありません" }, { status: 400 });

    // ---------- 取り下げる ----------
    if (action === "withdraw") {
      if (ret.claimant_id !== myId) return NextResponse.json({ error: "権限がありません" }, { status: 403 });
      if (!["requested", "disputed", "agreed"].includes(ret.status)) {
        return NextResponse.json({ error: "いまは、取り下げられません" }, { status: 400 });
      }
      await admin.from("return_shipments").delete().eq("return_id", ret.id);
      await admin.from("trade_returns").update({ status: "withdrawn" }).eq("id", ret.id);
      await say("🚨 商品のトラブルの申告が、取り下げられました。取引は、そのまま続きます。");
      await notify(partnerId, "トラブルの申告が取り下げられました", "商品のトラブルの申告が、取り下げられました。取引は、そのまま続きます。");
      return NextResponse.json({ ok: true });
    }

    // ---------- 相手が同意する ----------
    if (action === "agree") {
      if (ret.defendant_id !== myId) return NextResponse.json({ error: "権限がありません" }, { status: 403 });
      if (ret.status !== "requested") return NextResponse.json({ error: "いまは、同意できません" }, { status: 400 });

      // 返品する荷物の大きさは、最初に発送したときの大きさにそろえる
      const { data: orig } = await admin.from("shipments").select("sender_id, size").eq("offer_id", offerId);
      const sizeOf = (senderId: string) => orig?.find((s) => s.sender_id === senderId)?.size ?? DEFAULT_RETURN_SIZE;
      // 申告した人は、相手の商品を返す。同意した人は、申告した人の商品を返す
      const rows = [
        { sender_id: ret.claimant_id, recipient_id: ret.defendant_id, size: sizeOf(ret.defendant_id) },
        { sender_id: ret.defendant_id, recipient_id: ret.claimant_id, size: sizeOf(ret.claimant_id) },
      ].map((r) => ({
        ...r,
        return_id: ret.id,
        shipping_fee: calcFees(r.size as any)?.shippingFee ?? calcFees(DEFAULT_RETURN_SIZE as any)!.shippingFee,
      }));
      await admin.from("return_shipments").delete().eq("return_id", ret.id);
      const { error } = await admin.from("return_shipments").insert(rows);
      if (error) return NextResponse.json({ error: "保存できませんでした" }, { status: 500 });
      const total = rows.reduce((s, r) => s + r.shipping_fee, 0);
      await admin.from("trade_returns").update({ status: "agreed", total_fee: total }).eq("id", ret.id);

      await say("🚨 返品に同意されました。商品に問題があった側が、返品の送料をお支払いください。お支払いが終わると、返品用のQRコードが表示されます。");
      await notify(ret.claimant_id, "返品に同意されました", "相手が返品に同意しました。返品の送料のお支払いが終わると、返品用のQRコードが表示されます。");
      return NextResponse.json({ ok: true });
    }

    // ---------- 相手が同意しない ----------
    if (action === "disagree") {
      if (ret.defendant_id !== myId) return NextResponse.json({ error: "権限がありません" }, { status: 403 });
      if (ret.status !== "requested") return NextResponse.json({ error: "いまは、返事できません" }, { status: 400 });
      await admin.from("trade_returns").update({ status: "disputed" }).eq("id", ret.id);
      await say("🚨 返品に同意されませんでした。運営者が、内容を確認します。しばらくお待ちください。");
      await notify(ret.claimant_id, "返品に同意されませんでした", "相手が返品に同意しませんでした。運営者が、内容を確認します。");
      return NextResponse.json({ ok: true });
    }

    // ---------- 返送した ----------
    if (action === "ship") {
      if (ret.status !== "paid") return NextResponse.json({ error: "いまは、返送できません" }, { status: 400 });
      const { data: rs } = await admin
        .from("return_shipments").select("*").eq("return_id", ret.id).eq("sender_id", myId).maybeSingle();
      if (!rs || rs.status !== "qr_issued") return NextResponse.json({ error: "返送の状態が正しくありません" }, { status: 400 });
      await admin.from("return_shipments")
        .update({ status: "shipped", shipped_at: new Date().toISOString() }).eq("id", rs.id);
      await say("📦 返品の荷物が、返送されました。届いたら、「返品を受け取りました」ボタンを押してください。");
      await notify(rs.recipient_id, "返品の荷物が返送されました", "返品の荷物が、返送されました。届いたら、取引の画面で、受け取りを確認してください。");
      return NextResponse.json({ ok: true });
    }

    // ---------- 返品を受け取った ----------
    if (action === "receive") {
      if (ret.status !== "paid") return NextResponse.json({ error: "いまは、受け取りを確認できません" }, { status: 400 });
      const { data: rs } = await admin
        .from("return_shipments").select("*").eq("return_id", ret.id).eq("recipient_id", myId).maybeSingle();
      if (!rs || rs.status !== "shipped") return NextResponse.json({ error: "まだ返送されていません" }, { status: 400 });
      await admin.from("return_shipments")
        .update({ status: "received", received_at: new Date().toISOString() }).eq("id", rs.id);

      const { data: all } = await admin.from("return_shipments").select("status").eq("return_id", ret.id);
      const allReceived = (all ?? []).length === 2 && (all ?? []).every((s) => s.status === "received");
      if (allReceived) {
        await admin.from("trade_returns").update({ status: "completed" }).eq("id", ret.id);
        await admin.from("trade_offers").update({ status: "cancelled" }).eq("id", offerId);
        await admin.from("items").update({ status: "available" })
          .in("id", [offer.offering_item_id, offer.requesting_item_id]).eq("status", "traded");
        await say("🎁 お互いの返品が終わりました。この交換は、キャンセルされました。商品は、また出品中に戻ります。");
        await notify(ret.claimant_id, "返品が完了しました", "お互いの返品が終わり、この交換はキャンセルされました。");
        await notify(ret.defendant_id, "返品が完了しました", "お互いの返品が終わり、この交換はキャンセルされました。");
      } else {
        await say("📦 返品の荷物の受け取りが、確認されました。もう一方の返品を、お待ちください。");
      }
      return NextResponse.json({ ok: true, completed: allReceived });
    }

    return NextResponse.json({ error: "操作が正しくありません" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "エラーが発生しました" }, { status: 500 });
  }
}
