"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  DEFAULT_COLOR,
  PRESET_COLORS,
  applyTheme,
  resetTheme,
  readSavedTheme,
  saveTheme,
  type TextMode,
} from "@/lib/theme";

const MODES: { key: TextMode; label: string }[] = [
  { key: "white", label: "白" },
  { key: "dark", label: "濃い色" },
];

export default function ThemeColorForm({
  userId,
  remoteColor,
  remoteText,
}: {
  userId: string;
  remoteColor: string | null;
  remoteText: string | null;
}) {
  const supabase = createClient();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const [color, setColor] = useState(DEFAULT_COLOR);
  const [mode, setMode] = useState<TextMode>("white");

  // アカウントに保存された色をデータベースへ書き込む（色を選び続けている間は、止まってから保存）
  function saveRemote(hex: string, m: TextMode) {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveState("saving");
    saveTimer.current = setTimeout(async () => {
      const { error } = await supabase
        .from("profiles")
        .update({ theme_color: hex, theme_text: m })
        .eq("id", userId);
      setSaveState(error ? "error" : "saved");
    }, 600);
  }

  useEffect(() => {
    if (remoteColor && /^#[0-9a-fA-F]{6}$/.test(remoteColor)) {
      const m: TextMode = remoteText === "dark" ? "dark" : "white";
      setColor(remoteColor);
      setMode(m);
      applyTheme(remoteColor, m);
      saveTheme(remoteColor, m);
      return;
    }
    const saved = readSavedTheme();
    if (saved) {
      setColor(saved.color);
      setMode(saved.mode);
    }
  }, []);

  function update(nextColor: string, nextMode: TextMode) {
    const hex = nextColor.toLowerCase();
    setColor(hex);
    setMode(nextMode);
    applyTheme(hex, nextMode);
    saveTheme(hex, nextMode);
    saveRemote(hex, nextMode);
  }

  function reset() {
    setColor(DEFAULT_COLOR);
    setMode("white");
    resetTheme();
    saveTheme(DEFAULT_COLOR, "white");
    saveRemote(DEFAULT_COLOR, "white");
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-2xl border border-hairline p-5">
        <p className="mb-1 text-sm font-medium text-ink">メインカラー</p>
        <p className="mb-4 text-xs text-subtle">
          ボタンやバッジなどの色を変えられます。選ぶとすぐに反映されます。
        </p>

        <div className="mb-5 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {PRESET_COLORS.map((c) => {
            const selected = color.toLowerCase() === c.hex.toLowerCase();
            return (
              <button
                key={c.hex}
                type="button"
                onClick={() => update(c.hex, mode)}
                aria-pressed={selected}
                className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs transition ${
                  selected ? "border-gold bg-gold-soft text-ink" : "border-hairline text-subtle hover:bg-neutral-50"
                }`}
              >
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-black/10"
                  style={{ backgroundColor: c.hex }}
                >
                  {selected && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#1a1a1a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </span>
                {c.name}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="custom-color" className="text-xs text-subtle">好きな色を選ぶ</label>
          <input
            id="custom-color"
            type="color"
            value={color}
            onChange={(e) => update(e.target.value, mode)}
            className="h-9 w-12 cursor-pointer rounded-lg border border-hairline bg-white p-1"
          />
          <span className="text-xs text-subtle">{color.toUpperCase()}</span>
        </div>
      </section>

      <section className="rounded-2xl border border-hairline p-5">
        <p className="mb-1 text-sm font-medium text-ink">ボタンの文字の色</p>
        <p className="mb-4 text-xs text-subtle">
          基本は白です。明るい色を選んで、白い文字が読みにくいときは「濃い色」に切り替えてください。
        </p>
        <div className="flex gap-2">
          {MODES.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => update(color, m.key)}
              aria-pressed={mode === m.key}
              className={`rounded-full border px-4 py-2 text-sm transition ${
                mode === m.key ? "border-gold bg-gold-soft text-gold-ink" : "border-hairline text-subtle hover:bg-neutral-50"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-hairline p-5">
        <p className="mb-3 text-xs text-subtle">プレビュー</p>
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-gold px-5 py-2.5 text-sm font-medium text-on-gold">交換オファーを送る</span>
          <span className="rounded-full bg-gold-soft px-3 py-1 text-xs text-gold-ink">交渉中です</span>
          <span className="rounded-full border border-gold/30 bg-gold-soft px-3 py-1 text-xs text-gold-ink">取引中</span>
        </div>
      </section>

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-subtle">
          {saveState === "saving" && "保存しています…"}
          {saveState === "saved" && "アカウントに保存しました。ほかの端末でも、ログインすると同じ色になります。"}
          {saveState === "error" && "アカウントへの保存に失敗しました。この端末には保存されています。"}
          {saveState === "idle" && "この設定はアカウントに保存され、ほかの端末でも同じ色になります。"}
        </p>
        <button
          type="button"
          onClick={reset}
          className="flex-shrink-0 rounded-full border border-hairline px-4 py-2 text-xs text-subtle transition hover:bg-neutral-50"
        >
          元の色に戻す
        </button>
      </div>
    </div>
  );
}
