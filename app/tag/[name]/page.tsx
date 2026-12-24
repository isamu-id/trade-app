import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { cleanTagName, tagKey } from "@/lib/tags";
import type { Item } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function TagPage({ params }: { params: { name: string } }) {
  const raw = decodeURIComponent(params.name);
  const name = cleanTagName(raw);
  const supabase = createClient();

  const { data: tag } = await supabase
    .from("tags")
    .select("id, name")
    .eq("name_key", tagKey(raw))
    .maybeSingle();

  let items: Item[] = [];
  if (tag) {
    const { data: links } = await supabase.from("item_tags").select("item_id").eq("tag_id", tag.id);
    const ids = (links ?? []).map((l) => l.item_id);
    if (ids.length > 0) {
      const { data } = await supabase
        .from("items")
        .select("*")
        .in("id", ids)
        .eq("status", "available")
        .order("created_at", { ascending: false });
      items = (data ?? []) as Item[];
    }
  }

  return (
    <main className="min-h-screen bg-white text-ink antialiased">
      <div className="mx-auto max-w-2xl px-5 py-8 sm:px-8">
        <Link href="/" className="-ml-1 mb-6 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-subtle transition hover:bg-gold-soft hover:text-gold-ink">
          ← トップに戻る
        </Link>

        <div className="mb-6">
          <div className="mb-1 flex items-center gap-3">
            <h1 className="text-xl font-medium text-ink"><span className="text-gold-ink">#</span>{tag?.name ?? name}</h1>
            <span className="rounded-full border border-hairline px-3 py-0.5 text-xs text-subtle">{items.length}件</span>
          </div>
          <p className="text-xs text-subtle">このタグが付いた、出品中の商品一覧</p>
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-hairline py-16 text-center">
            <p className="text-sm text-subtle">
              {tag ? "このタグの商品は、いまありません" : "このタグは、まだ使われていません"}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {items.map((item) => (
              <Link key={item.id} href={`/items/${item.id}`} className="group block">
                <div className="mb-1.5 aspect-square overflow-hidden rounded-xl bg-neutral-100">
                  {item.images?.[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.images[0]} alt={item.title} className="h-full w-full object-contain transition duration-300 group-hover:scale-105" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <span className="text-xs text-subtle">画像なし</span>
                    </div>
                  )}
                </div>
                <p className="truncate text-xs font-medium text-ink">{item.title}</p>
                <p className="text-[11px] text-subtle">{item.condition}</p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
