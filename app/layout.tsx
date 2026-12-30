import type { Metadata, Viewport } from "next";
import "./globals.css";
import { THEME_SCRIPT, computeTheme, type TextMode } from "@/lib/theme";
import ThemeSync from "@/components/ThemeSync";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "物々交換",
  description: "誰とでもいつでも物々交換できるサイト",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

// ログインしているとき、アカウントに保存された色をサーバー側で読み込む
// （端末の保存領域が消えても、色が戻らないようにするため）
async function loadServerTheme(): Promise<{ color: string; mode: TextMode } | null> {
  try {
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return null;
    const { data } = await supabase
      .from("profiles")
      .select("theme_color, theme_text")
      .eq("id", auth.user.id)
      .maybeSingle();
    const color = data?.theme_color;
    if (!color || !/^#[0-9a-fA-F]{6}$/.test(color)) return null;
    return { color, mode: data?.theme_text === "dark" ? "dark" : "white" };
  } catch {
    return null;
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const serverTheme = await loadServerTheme();
  const v = serverTheme ? computeTheme(serverTheme.color, serverTheme.mode) : null;
  const htmlStyle = v
    ? ({
        "--color-gold": v.gold,
        "--color-gold-soft": v.soft,
        "--color-gold-ink": v.ink,
        "--color-on-gold": v.on,
      } as React.CSSProperties)
    : undefined;

  return (
    <html lang="ja" suppressHydrationWarning style={htmlStyle}>
      <head>
        {/* アカウントの色がないときだけ、端末に保存された色を使う */}
        {!serverTheme && <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />}
      </head>
      <body>
        <ThemeSync serverTheme={serverTheme} />
        {children}
      </body>
    </html>
  );
}
