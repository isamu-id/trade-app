"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { applyTheme, saveTheme, type TextMode } from "@/lib/theme";

// ログインしているとき、アカウントに保存された色を読み込んで反映する
export default function ThemeSync({
  serverTheme = null,
}: {
  serverTheme?: { color: string; mode: TextMode } | null;
}) {
  useEffect(() => {
    // サーバーがアカウントの色を読み込みずみなら、端末にも保存しておくだけでよい
    if (serverTheme) {
      saveTheme(serverTheme.color, serverTheme.mode);
      return;
    }
    (async () => {
      try {
        const supabase = createClient();
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) return;

        // 同じタブでは1回だけ読み込む
        const flag = `kaecco-theme-synced:${auth.user.id}`;
        if (sessionStorage.getItem(flag)) return;

        const { data } = await supabase
          .from("profiles")
          .select("theme_color, theme_text")
          .eq("id", auth.user.id)
          .maybeSingle();

        sessionStorage.setItem(flag, "1");
        const color = data?.theme_color;
        if (color && /^#[0-9a-fA-F]{6}$/.test(color)) {
          const mode: TextMode = data?.theme_text === "dark" ? "dark" : "white";
          applyTheme(color, mode);
          saveTheme(color, mode);
        }
      } catch {
        // 読み込めなくても、端末に保存された色をそのまま使う
      }
    })();
  }, [serverTheme]);

  return null;
}
