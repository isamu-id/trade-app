import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import SentOffers, { type SentOffer } from "./sent-offers";

export const dynamic = "force-dynamic";

export default async function SentOffersPage() {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/");
  const myId = auth.user.id;

  // 自分が送ったオファーのうち、返事待ちのものと、ことわられたもの
  const { data: offers } = await supabase
    .from("trade_offers")
    .select(`
      id, status, created_at, offerer_hidden, discussion_started,
      offering_item:offering_item_id(id, title, images),
      requesting_item:requesting_item_id(id, title, images, owner_id)
    `)
    .eq("offerer_id", myId)
    .in("status", ["pending", "rejected"])
    .order("created_at", { ascending: false });

  const visible = (offers ?? []).filter((o: any) => !o.offerer_hidden);

  const ownerIds = [
    ...new Set(
      visible
        .map((o: any) => (Array.isArray(o.requesting_item) ? o.requesting_item[0] : o.requesting_item)?.owner_id)
        .filter(Boolean)
    ),
  ] as string[];
  const { data: profiles } = ownerIds.length > 0
    ? await supabase.from("profiles").select("id, username").in("id", ownerIds)
    : { data: [] };
  const nameMap = new Map((profiles ?? []).map((p) => [p.id, p.username]));

  const list: SentOffer[] = visible.map((o: any) => {
    const mine = Array.isArray(o.offering_item) ? o.offering_item[0] : o.offering_item;
    const theirs = Array.isArray(o.requesting_item) ? o.requesting_item[0] : o.requesting_item;
    return {
      id: o.id,
      status: o.status as "pending" | "rejected",
      createdAt: o.created_at,
      discussionStarted: !!o.discussion_started,
      myItem: { title: mine?.title ?? "—", image: mine?.images?.[0] ?? null },
      theirItem: { title: theirs?.title ?? "—", image: theirs?.images?.[0] ?? null },
      partnerUsername: nameMap.get(theirs?.owner_id) ?? "不明",
      partnerId: theirs?.owner_id ?? "",
    };
  });

  return (
    <main className="min-h-screen bg-white text-ink antialiased">
      <div className="mx-auto max-w-2xl px-5 py-8 sm:px-8">
        <Link href="/" className="-ml-1 mb-6 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-subtle transition hover:bg-gold-soft hover:text-gold-ink">
          ← トップに戻る
        </Link>
        <h1 className="mb-1 text-2xl font-semibold tracking-tight text-ink">オファーを送ったもの</h1>
        <p className="mb-6 text-sm text-subtle">あなたが送った、返事待ちのオファーです。</p>
        <SentOffers offers={list} />
      </div>
    </main>
  );
}
