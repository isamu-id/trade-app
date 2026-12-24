import { createClient } from "@/lib/supabase/server";
import { notFound, redirect } from "next/navigation";
import EditItemForm from "./edit-item-form";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function EditItemPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/");

  const { data: item } = await supabase
    .from("items")
    .select("*")
    .eq("id", params.id)
    .eq("owner_id", auth.user.id)
    .single();

  if (!item) notFound();

  const { data: itemTags } = await supabase
    .from("item_tags")
    .select("tags(id, name)")
    .eq("item_id", item.id);
  const initialTags = (itemTags ?? [])
    .map((r: any) => (Array.isArray(r.tags) ? r.tags[0] : r.tags))
    .filter(Boolean)
    .map((t: any) => ({ id: t.id as string, name: t.name as string }));

  return (
    <main className="min-h-screen bg-white text-ink antialiased">
      <div className="mx-auto max-w-lg px-5 py-8 sm:px-8">
        <Link href="/items/mine" className="-ml-1 mb-6 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-subtle transition hover:bg-gold-soft hover:text-gold-ink">
          ← 出品中の商品に戻る
        </Link>
        <h1 className="mb-8 text-2xl font-semibold tracking-tight text-ink">商品を編集する</h1>
        <EditItemForm item={item} initialTags={initialTags} />
      </div>
    </main>
  );
}
