import type { SupabaseClient } from "@supabase/supabase-js";

export const MAX_TAGS = 5;
export const MAX_TAG_LENGTH = 20;

export type TagValue = { id?: string; name: string };

// 表示用の名前：全角英数字を半角にそろえ、「#」と空白を取り除く
export function cleanTagName(raw: string): string {
  return raw.normalize("NFKC").replace(/[#＃\s]/g, "");
}

// 同じ名前かどうかを見分けるための鍵：大文字と小文字も同じにする
export function tagKey(raw: string): string {
  return cleanTagName(raw).toLowerCase();
}

// 商品のタグを保存する（なければ作り、付け直す）
export async function saveItemTags(
  supabase: SupabaseClient,
  itemId: string,
  userId: string,
  tags: TagValue[]
): Promise<string | null> {
  // 重複を取り除く
  const seen = new Set<string>();
  const unique = tags
    .map((t) => ({ ...t, name: cleanTagName(t.name) }))
    .filter((t) => {
      const k = t.name.toLowerCase();
      if (!t.name || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, MAX_TAGS);

  // まだ作られていないタグだけ作る（同じ名前があれば、何もしない）
  const toCreate = unique.filter((t) => !t.id);
  if (toCreate.length > 0) {
    const { error } = await supabase.from("tags").upsert(
      toCreate.map((t) => ({ name: t.name, name_key: t.name.toLowerCase(), created_by: userId })),
      { onConflict: "name_key", ignoreDuplicates: true }
    );
    if (error) return "タグを作れませんでした: " + error.message;
  }

  // すべてのタグの id を、名前の鍵から取り直す
  let ids: string[] = [];
  if (unique.length > 0) {
    const { data, error } = await supabase
      .from("tags").select("id")
      .in("name_key", unique.map((t) => t.name.toLowerCase()));
    if (error) return "タグを読み込めませんでした: " + error.message;
    ids = (data ?? []).map((r) => r.id);
  }

  const { error: delError } = await supabase.from("item_tags").delete().eq("item_id", itemId);
  if (delError) return "タグを保存できませんでした: " + delError.message;

  if (ids.length > 0) {
    const { error } = await supabase
      .from("item_tags").insert(ids.map((tag_id) => ({ item_id: itemId, tag_id })));
    if (error) return "タグを保存できませんでした: " + error.message;
  }
  return null;
}
