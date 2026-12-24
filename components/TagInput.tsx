"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MAX_TAGS, MAX_TAG_LENGTH, cleanTagName, tagKey, type TagValue } from "@/lib/tags";

type Suggestion = { id: string; name: string; count: number };

export default function TagInput({
  value,
  onChange,
}: {
  value: TagValue[];
  onChange: (tags: TagValue[]) => void;
}) {
  const supabase = createClient();
  const [input, setInput] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [exactExists, setExactExists] = useState(false);
  const [message, setMessage] = useState("");

  const cleaned = cleanTagName(input);
  const key = tagKey(input);
  const full = value.length >= MAX_TAGS;

  // 入力に合わせて、すでにあるタグを探す
  useEffect(() => {
    if (!key) { setSuggestions([]); setExactExists(false); return; }
    const timer = setTimeout(async () => {
      const { data } = await supabase
        .from("tags")
        .select("id, name, name_key, item_tags(count)")
        .ilike("name_key", `%${key.replace(/[%_\\]/g, "")}%`)
        .limit(8);
      const list: Suggestion[] = (data ?? []).map((t: any) => ({
        id: t.id,
        name: t.name,
        count: t.item_tags?.[0]?.count ?? 0,
      }));
      list.sort((a, b) => b.count - a.count);
      setSuggestions(list);
      setExactExists((data ?? []).some((t: any) => t.name_key === key));
    }, 250);
    return () => clearTimeout(timer);
  }, [key]);

  function add(tag: TagValue) {
    setMessage("");
    if (full) { setMessage(`タグは${MAX_TAGS}個までです`); return; }
    if (value.some((v) => tagKey(v.name) === tagKey(tag.name))) {
      setMessage("すでに付けています");
      return;
    }
    onChange([...value, tag]);
    setInput("");
    setSuggestions([]);
  }

  function addTyped() {
    if (!cleaned) return;
    if (cleaned.length > MAX_TAG_LENGTH) { setMessage(`タグは${MAX_TAG_LENGTH}文字までです`); return; }
    const existing = suggestions.find((s) => tagKey(s.name) === key);
    add(existing ? { id: existing.id, name: existing.name } : { name: cleaned });
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {value.map((t) => (
          <span key={t.name} className="inline-flex items-center gap-1 rounded-full bg-gold-soft px-3 py-1 text-xs text-gold-ink">
            #{t.name}
            <button type="button" aria-label={`${t.name}を外す`} onClick={() => onChange(value.filter((v) => v !== t))} className="text-gold-ink/60 hover:text-gold-ink">✕</button>
          </span>
        ))}
        {value.length === 0 && <span className="text-xs text-subtle">タグはまだありません</span>}
      </div>

      <input
        type="text"
        value={input}
        onChange={(e) => { setInput(e.target.value); setMessage(""); }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); addTyped(); }
        }}
        disabled={full}
        placeholder={full ? `タグは${MAX_TAGS}個までです` : "タグを検索、または新しく作る"}
        className="w-full rounded-2xl border border-hairline px-4 py-3 text-sm text-ink outline-none transition focus:border-gold focus:ring-4 focus:ring-gold-soft disabled:bg-neutral-50"
      />
      {message && <p className="mt-1.5 text-xs text-red-500">{message}</p>}
      {cleaned.length > MAX_TAG_LENGTH && !message && (
        <p className="mt-1.5 text-xs text-red-500">タグは{MAX_TAG_LENGTH}文字までです（いま{cleaned.length}文字）</p>
      )}

      {key && !full && (
        <div className="mt-2 overflow-hidden rounded-xl border border-hairline">
          {suggestions.map((s) => {
            const added = value.some((v) => tagKey(v.name) === tagKey(s.name));
            return (
              <button
                key={s.id}
                type="button"
                disabled={added}
                onClick={() => add({ id: s.id, name: s.name })}
                className="flex w-full items-center justify-between border-b border-hairline px-3 py-2.5 text-left text-sm last:border-b-0 hover:bg-gold-soft disabled:opacity-50"
              >
                <span className="text-ink">#{s.name}</span>
                <span className="text-xs text-subtle">{added ? "追加ずみ" : `${s.count}件`}</span>
              </button>
            );
          })}
          {!exactExists && cleaned.length > 0 && cleaned.length <= MAX_TAG_LENGTH && (
            <button
              type="button"
              onClick={addTyped}
              className="flex w-full items-center justify-between bg-neutral-50 px-3 py-2.5 text-left text-sm hover:bg-gold-soft"
            >
              <span className="text-ink">#{cleaned} を新しく作る</span>
              <span className="text-xs text-gold-ink">作成</span>
            </button>
          )}
        </div>
      )}
      <p className="mt-1.5 text-xs text-subtle">{value.length}/{MAX_TAGS}個。すでにあるタグは、選ぶだけで付けられます。</p>
    </div>
  );
}
