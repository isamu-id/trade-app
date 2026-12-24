"use client";

import { useState } from "react";
import Link from "next/link";
import { cleanTagName } from "@/lib/tags";

export type TagCount = { name: string; count: number };

export default function HashtagChips({ tags }: { tags: TagCount[] }) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");

  const k = cleanTagName(query).toLowerCase();
  const shown = tags.filter((t) => t.name.toLowerCase().includes(k));

  return (
    <div>
      <div className="relative mb-3">
        <span aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-subtle">#</span>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="タグを検索"
          aria-label="タグを検索"
          className="w-full rounded-2xl border border-hairline bg-white py-3 pl-9 pr-4 text-sm text-ink outline-none transition placeholder:text-subtle focus:border-gold focus:ring-4 focus:ring-gold-soft"
        />
      </div>

      {tags.length === 0 ? (
        <p className="text-sm text-subtle">まだタグがありません。出品するときに、タグを付けてみましょう。</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-subtle">このタグはまだありません</p>
      ) : (
        <>
          <div
            className="flex flex-wrap gap-2 overflow-hidden transition-all duration-300"
            style={{ maxHeight: expanded ? "800px" : "40px" }}
          >
            {shown.map((t) => (
              <Link
                key={t.name}
                href={`/tag/${encodeURIComponent(t.name)}`}
                className="flex-shrink-0 rounded-full border border-hairline bg-white px-4 py-2 text-sm text-subtle transition hover:border-gold hover:bg-gold-soft hover:text-gold-ink"
              >
                #{t.name}
                <span className="ml-1 text-[11px] opacity-70">{t.count}</span>
              </Link>
            ))}
          </div>
          <button
            onClick={() => setExpanded((v) => !v)}
            className="mt-2.5 flex items-center gap-1 text-xs text-gold-ink transition hover:text-gold-ink/80"
          >
            {expanded ? "閉じる ▲" : "すべて表示 ▼"}
          </button>
        </>
      )}
    </div>
  );
}
