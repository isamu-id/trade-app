import LegalPage from "@/components/LegalPage";
import { createClient } from "@/lib/supabase/server";
import ContactForm from "./contact-form";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "お問い合わせ｜kaecco" };

export default async function ContactPage() {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();

  return (
    <LegalPage title="お問い合わせ">
      <p className="-mt-3 text-subtle">
        サービスについてのご質問、取引のトラブル、不具合の報告、退会のお申し込みなどは、こちらからご連絡ください。ご返信まで、お時間をいただくことがあります。
      </p>
      {auth.user ? (
        <ContactForm userId={auth.user.id} defaultEmail={auth.user.email ?? ""} />
      ) : (
        <div className="rounded-2xl border border-hairline bg-neutral-50 px-5 py-6 text-sm text-subtle">
          <p>お問い合わせは、ログインしてから、お送りください。</p>
          <Link href="/" className="mt-3 inline-block text-gold-ink hover:underline">ログインする →</Link>
          <p className="mt-4 text-xs">ログインできない場合は、【連絡先メールアドレスを入力】まで、ご連絡ください。</p>
        </div>
      )}
    </LegalPage>
  );
}
