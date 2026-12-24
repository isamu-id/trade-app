import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import AddressForm from "./address-form";

export const dynamic = "force-dynamic";

export default async function AddressPage({
  searchParams,
}: {
  searchParams: { next?: string };
}) {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/");

  const { data: address } = await supabase
    .from("shipping_addresses")
    .select("full_name, postal_code, address, phone")
    .eq("user_id", auth.user.id)
    .maybeSingle();

  // 戻り先は、このサイト内のパスだけを許可する
  const next =
    searchParams.next && searchParams.next.startsWith("/") && !searchParams.next.startsWith("//")
      ? searchParams.next
      : "/settings";

  return (
    <main className="min-h-screen bg-white text-ink antialiased">
      <div className="mx-auto max-w-2xl px-5 py-8 sm:px-8">
        <Link
          href={next}
          className="-ml-1 mb-6 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-subtle transition hover:bg-gold-soft hover:text-gold-ink"
        >
          ← 戻る
        </Link>
        <h1 className="mb-1 text-2xl font-semibold tracking-tight text-ink">発送先の住所</h1>
        <p className="mb-6 text-sm leading-relaxed text-subtle">
          匿名配送で、荷物を受け取るための住所です。取引の相手には表示されません。
          配送業者に荷物を届けてもらうときにだけ使われます。
        </p>
        <AddressForm
          userId={auth.user.id}
          initial={
            address
              ? {
                  fullName: address.full_name,
                  postalCode: address.postal_code,
                  address: address.address,
                  phone: address.phone,
                }
              : null
          }
          next={next}
        />
      </div>
    </main>
  );
}
