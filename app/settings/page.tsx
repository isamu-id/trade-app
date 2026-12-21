import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import ThemeColorForm from "./theme-color-form";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/");

  const { data: profile } = await supabase
    .from("profiles")
    .select("theme_color, theme_text")
    .eq("id", auth.user.id)
    .maybeSingle();

  return (
    <main className="min-h-screen bg-white text-ink antialiased">
      <div className="mx-auto max-w-2xl px-5 py-8 sm:px-8">
        <Link
          href="/"
          className="-ml-1 mb-6 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-subtle transition hover:bg-gold-soft hover:text-gold-ink"
        >
          ← トップに戻る
        </Link>
        <h1 className="mb-6 text-2xl font-semibold tracking-tight text-ink">設定</h1>
        <ThemeColorForm
          userId={auth.user.id}
          remoteColor={profile?.theme_color ?? null}
          remoteText={profile?.theme_text ?? null}
        />
      </div>
    </main>
  );
}
