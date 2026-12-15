"use client";

import { useEffect, useState } from "react";
import {
  THEME_KEY,
  DEFAULT_COLOR,
  PRESET_COLORS,
  applyThemeColor,
  resetThemeColor,
  isReadableColor,
} from "@/lib/theme";

export default function ThemeColorForm() {
  const [current, setCurrent] = useState(DEFAULT_COLOR);
  const [custom, setCustom] = useState(DEFAULT_COLOR);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved && /^#[0-9a-fA-F]{6}$/.test(saved)) {
        setCurrent(saved);
        setCustom(saved);
      }
    } catch {}
  }, []);

  function choose(hex: string) {
    const value = hex.toLowerCase();
    if (!isReadableColor(value)) {
      setMessage("明るすぎる色は、白い文字が読みにくくなります。もう少し濃い色を選んでください。");
      return;
    }
    setMessage(null);
    setCurrent(value);
    setCustom(value);
    applyThemeColor(value);
    try {
      if (value === DEFAULT_COLOR) localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, value);
    } catch {}
  }

  function reset() {
    setMessage(null);
    setCurrent(DEFAULT_COLOR);
    setCustom(DEFAULT_COLOR);
    resetThemeColor();
    try { localStorage.removeItem(THEME_KEY); } catch {}
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-2xl border border-hairline p-5">
        <p className="mb-1 text-sm font-medium text-ink">メインカラー</p>
        <p className="mb-4 text-xs text-subtle">
          ボタンやバッジなどの色を変えられます。選ぶとすぐに反映されます。
        </p>

        <div className="mb-5 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {PRESET_COLORS.map((c) => {
            const selected = current.toLowerCase() === c.hex.toLowerCase();
            return (
              <button
                key={c.hex}
                type="button"
                onClick={() => choose(c.hex)}
                aria-pressed={selected}
                className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs transition ${
                  selected ? "border-gold bg-gold-soft text-ink" : "border-hairline text-subtle hover:bg-neutral-50"
                }`}
              >
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-full text-white"
                  style={{ backgroundColor: c.hex }}
                >
                  {selected && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
            value={custom}
            onChange={(e) => choose(e.target.value)}
            className="h-9 w-12 cursor-pointer rounded-lg border border-hairline bg-white p-1"
          />
          <span className="text-xs text-subtle">{custom.toUpperCase()}</span>
        </div>

        {message && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-500">{message}</p>}
      </section>

      <section className="rounded-2xl border border-hairline p-5">
        <p className="mb-3 text-xs text-subtle">プレビュー</p>
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-gold px-5 py-2.5 text-sm font-medium text-white">交換オファーを送る</span>
          <span className="rounded-full bg-gold-soft px-3 py-1 text-xs text-gold">交渉中です</span>
          <span className="rounded-full border border-gold/30 bg-gold-soft px-3 py-1 text-xs text-gold">取引中</span>
        </div>
      </section>

      <div className="flex items-center justify-between">
        <p className="text-xs text-subtle">この設定は、いま使っている端末とブラウザに保存されます。</p>
        <button
          type="button"
          onClick={reset}
          className="rounded-full border border-hairline px-4 py-2 text-xs text-subtle transition hover:bg-neutral-50"
        >
          元の色に戻す
        </button>
      </div>
    </div>
  );
}
