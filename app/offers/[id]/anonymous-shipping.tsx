"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { SHIPPING_SIZES, SERVICE_FEE_RATE, calcFees, type ShippingSizeKey } from "@/lib/shipping/pricing";

type Props = {
  offerId: string;
  hasMyAddress: boolean;
  partnerHasAddress: boolean;
  myShipment: {
    size: string;
    total: number;
    shipping_fee: number;
    service_fee: number;
    payment_status: string;
    status: string;
    qr_payload: string | null;
  } | null;
  partnerPaid: boolean;
  justPaid: boolean;
  required?: boolean;
};

const yen = (n: number) => `${n.toLocaleString()}円`;

export default function AnonymousShipping({
  offerId,
  hasMyAddress,
  partnerHasAddress,
  myShipment,
  partnerPaid,
  justPaid,
  required = false,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(required || !!myShipment || justPaid);
  const [size, setSize] = useState<ShippingSizeKey>("s60");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fees = calcFees(size)!;
  const paid = myShipment?.payment_status === "paid";
  const qrIssued = myShipment?.status === "qr_issued" && !!myShipment.qr_payload;

  // 支払い済みで、QRコードがまだのあいだは、5秒ごとに自動で画面を更新する
  // （相手が支払うと、こちらの画面にも自動でQRコードが出る）
  const waitingForQr = paid && !qrIssued;
  useEffect(() => {
    if (!waitingForQr) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [waitingForQr, router]);

  async function handlePay() {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/shipping/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offerId, size }),
      });
      const json = await res.json();
      if (!res.ok || !json.url) {
        setError(json.error ?? "決済画面を開けませんでした");
        setLoading(false);
        return;
      }
      window.location.href = json.url;
    } catch {
      setError("通信に失敗しました。もう一度お試しください");
      setLoading(false);
    }
  }

  return (
    <div className="mb-4 rounded-2xl border border-hairline p-4">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between text-left"
      >
        <div>
          <p className="text-sm font-medium text-ink">📮 匿名配送を使う</p>
          <p className="mt-0.5 text-xs text-subtle">
            {required
              ? "この取引は、匿名配送のみです。住所を知らせずに発送します。"
              : "住所を知らせずに発送できます。使わない場合は、下の「自分で発送」を使ってください。"}
          </p>
        </div>
        <span className="text-subtle" aria-hidden="true">{open ? "−" : "＋"}</span>
      </button>

      {open && (
        <div className="mt-4 border-t border-hairline pt-4">
          {qrIssued ? (
            <div className="flex flex-col items-center gap-3">
              <p className="text-sm font-medium text-ink">発送用のQRコード</p>
              <div className="rounded-xl border border-hairline bg-white p-4">
                <QRCodeSVG value={myShipment!.qr_payload!} size={176} />
              </div>
              <p className="rounded-full bg-gold-soft px-3 py-1 text-xs text-gold-ink">
                仮のQRコードです（本番では、ヤマト運輸のQRコードに切り替わります）
              </p>
              <p className="text-center text-xs leading-relaxed text-subtle">
                荷物を持って、コンビニやヤマトの営業所で、このQRコードを端末にかざして発送してください。
                相手の住所は、お互いに表示されません。
              </p>
            </div>
          ) : paid ? (
            <div className="rounded-xl bg-gold-soft px-4 py-3">
              <p className="text-sm font-medium text-gold-ink">お支払いが完了しました</p>
              <p className="mt-1 text-xs text-gold-ink/70">
                相手のお支払いが終わると、発送用のQRコードが表示されます。しばらくお待ちください。
              </p>
            </div>
          ) : !hasMyAddress ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-ink">はじめに、荷物を受け取る住所を登録してください。</p>
              <Link
                href={`/settings/address?next=/offers/${offerId}`}
                className="rounded-full bg-gold py-3 text-center text-sm font-medium text-on-gold transition hover:bg-gold/90"
              >
                住所を登録する
              </Link>
            </div>
          ) : !partnerHasAddress ? (
            <p className="text-sm text-subtle">相手が住所を登録するまで、お待ちください。</p>
          ) : (
            <div className="flex flex-col gap-4">
              <div>
                <p className="mb-2 text-xs text-subtle">荷物のサイズを選んでください</p>
                <div className="flex flex-col gap-2">
                  {SHIPPING_SIZES.map((s) => (
                    <label
                      key={s.key}
                      className={`flex cursor-pointer items-center justify-between rounded-xl border px-4 py-3 transition ${
                        size === s.key ? "border-gold bg-gold-soft" : "border-hairline"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="size"
                          checked={size === s.key}
                          onChange={() => setSize(s.key)}
                          className="accent-[var(--gold,#c9a24b)]"
                        />
                        <span>
                          <span className="block text-sm text-ink">{s.label}</span>
                          <span className="block text-xs text-subtle">{s.hint}</span>
                        </span>
                      </span>
                      <span className="text-sm text-ink">{yen(s.fee)}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-gold-soft px-4 py-3 text-sm text-gold-ink">
                <div className="flex justify-between"><span>送料</span><span>{yen(fees.shippingFee)}</span></div>
                <div className="flex justify-between">
                  <span>kaecco 手数料（送料の{Math.round(SERVICE_FEE_RATE * 100)}%）</span>
                  <span>{yen(fees.serviceFee)}</span>
                </div>
                <div className="mt-1 flex justify-between border-t border-gold-ink/20 pt-1 font-medium">
                  <span>お支払い合計</span><span>{yen(fees.total)}</span>
                </div>
              </div>

              {partnerPaid && (
                <p className="text-xs text-subtle">相手はお支払いが完了しています。</p>
              )}
              {error && <p className="text-sm text-red-500">{error}</p>}

              <button
                type="button"
                onClick={handlePay}
                disabled={loading}
                className="rounded-full bg-gold py-3 text-sm font-medium text-on-gold transition hover:bg-gold/90 disabled:opacity-50"
              >
                {loading ? "決済画面を開いています…" : `${yen(fees.total)}を支払う`}
              </button>
              <p className="text-xs leading-relaxed text-subtle">
                カード決済は Stripe で安全に行われます。2人ともお支払いが終わると、QRコードが表示されます。
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
