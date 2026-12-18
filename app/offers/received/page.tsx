import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import ReceivedOffers, { type ReceivedGroup } from "./received-offers";

export const dynamic = "force-dynamic";

export default async function ReceivedOffersPage() {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/");
  const myId = auth.user.id;

  // 自分の商品
  const { data: myItems } = await supabase
    .from("items")
    .select("id, title, images, desired_items_text, status")
    .eq("owner_id", myId);
  const myItemIds = (myItems ?? []).map((i) => i.id);

  let groups: ReceivedGroup[] = [];

  if (myItemIds.length > 0) {
    // 自分の商品に届いた、まだ自分が承諾していないオファー
    const { data: offers } = await supabase
      .from("trade_offers")
      .select(`
        id, created_at, offerer_id, requesting_item_id, requester_hidden, offerer_accepted, discussion_started,
        offering_item:offering_item_id(id, title, images, condition),
        offerer:offerer_id(id, username, avatar_url)
      `)
      .in("requesting_item_id", myItemIds)
      .eq("status", "pending")
      .eq("requester_accepted", false)
      .order("created_at", { ascending: false });

    const visible = (offers ?? []).filter((o: any) => !o.requester_hidden);

    // 送ってきた人の評価
    const offererIds = [...new Set(visible.map((o: any) => o.offerer_id))];
    const ratingMap = new Map<string, { sum: number; count: number }>();
    if (offererIds.length > 0) {
      const { data: reviews } = await supabase
        .from("reviews")
        .select("reviewee_id, rating")
        .in("reviewee_id", offererIds);
      for (const r of reviews ?? []) {
        const cur = ratingMap.get(r.reviewee_id) ?? { sum: 0, count: 0 };
        cur.sum += r.rating;
        cur.count += 1;
        ratingMap.set(r.reviewee_id, cur);
      }
    }

    const itemMap = new Map((myItems ?? []).map((i) => [i.id, i]));
    const byItem = new Map<string, ReceivedGroup>();

    for (const o of visible as any[]) {
      const offering = Array.isArray(o.offering_item) ? o.offering_item[0] : o.offering_item;
      const offerer = Array.isArray(o.offerer) ? o.offerer[0] : o.offerer;
      const mine = itemMap.get(o.requesting_item_id);
      if (!mine) continue;

      if (!byItem.has(mine.id)) {
        byItem.set(mine.id, {
          item: {
            id: mine.id,
            title: mine.title,
            image: mine.images?.[0] ?? null,
            desired: mine.desired_items_text ?? null,
          },
          offers: [],
        });
      }
      const rating = ratingMap.get(o.offerer_id);
      byItem.get(mine.id)!.offers.push({
        id: o.id,
        createdAt: o.created_at,
        offererId: o.offerer_id,
        username: offerer?.username ?? "不明",
        avatarUrl: offerer?.avatar_url ?? null,
        ratingAvg: rating ? rating.sum / rating.count : null,
        ratingCount: rating?.count ?? 0,
        offerItem: {
          title: offering?.title ?? "—",
          image: offering?.images?.[0] ?? null,
          condition: offering?.condition ?? null,
        },
        discussionStarted: !!o.discussion_started,
      });
    }

    // オファーが多い商品を上に、同数なら新しいものを上に
    groups = [...byItem.values()].sort(
      (a, b) =>
        b.offers.length - a.offers.length ||
        new Date(b.offers[0].createdAt).getTime() - new Date(a.offers[0].createdAt).getTime()
    );
  }

  return (
    <main className="min-h-screen bg-white text-ink antialiased">
      <div className="mx-auto max-w-2xl px-5 py-8 sm:px-8">
        <Link href="/" className="-ml-1 mb-6 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-subtle transition hover:bg-gold-soft hover:text-gold-ink">
          ← トップに戻る
        </Link>
        <h1 className="mb-1 text-2xl font-semibold tracking-tight text-ink">オファーを送られたもの</h1>
        <p className="mb-6 text-sm text-subtle">あなたの商品に届いたオファーです。取引をはじめると、チャットで話し合えます。</p>
        <ReceivedOffers groups={groups} />
      </div>
    </main>
  );
}
