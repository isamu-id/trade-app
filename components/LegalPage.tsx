import Link from "next/link";

// 利用規約・プライバシーポリシーなど、文章のページ共通の枠
export default function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-white text-ink antialiased">
      <div className="mx-auto max-w-2xl px-5 py-8 sm:px-8">
        <Link
          href="/"
          className="-ml-1 mb-6 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-subtle transition hover:bg-gold-soft hover:text-gold-ink"
        >
          ← トップに戻る
        </Link>
        <h1 className="mb-1 text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        {updated && <p className="mb-8 text-xs text-subtle">{updated}</p>}
        <div className="flex flex-col gap-7 text-sm leading-relaxed text-ink">{children}</div>
        <nav className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-hairline pt-6 text-xs text-subtle">
          <Link href="/terms" className="hover:text-gold-ink">利用規約</Link>
          <Link href="/privacy" className="hover:text-gold-ink">プライバシーポリシー</Link>
          <Link href="/tokushoho" className="hover:text-gold-ink">特定商取引法に基づく表記</Link>
          <Link href="/contact" className="hover:text-gold-ink">お問い合わせ</Link>
        </nav>
      </div>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-base font-semibold text-ink">{title}</h2>
      <div className="flex flex-col gap-2 text-subtle">{children}</div>
    </section>
  );
}

export function List({ items }: { items: string[] }) {
  return (
    <ul className="ml-5 list-disc space-y-1">
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}
