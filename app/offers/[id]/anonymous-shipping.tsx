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
  level: { level: number; dailyLimit: number; usedToday: number; remainingToday: number };
  justPaid: boolean;
  required?: boolean;
  iShipped?: boolean;
};

const yen = (n: number) => `${n.toLocaleString()}円`;

export default function AnonymousShipping({
  offerId,
  hasMyAddress,
  partnerHasAddress,
  myShipment,
  partnerPaid,
  level,
  justPaid,
  required = false,
  iShipped = false,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(required || !!myShipment || justPaid);
  const [size, setSize] = useState<ShippingSizeKey>("s60");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [changing, setChanging] = useState(false);
  const [newSize, setNewSize] = useState<ShippingSizeKey | null>(null);
  const [changeError, setChangeError] = useState("");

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

  // 差額のお支払いから戻った直後は、変更の反映を待って、数回だけ自動で更新する
  useEffect(() => {
    if (!justPaid) return;
    let n = 0;
    const timer = setInterval(() => {
      router.refresh();
      if (++n >= 5) clearInterval(timer);
    }, 3000);
    return () => clearInterval(timer);
  }, [justPaid, router]);

  const currentTotal = myShipment?.total ?? 0;
  const newFees = newSize ? calcFees(newSize) : null;
  const diff = newFees ? newFees.total - currentTotal : 0;

  async function handleChangeSize() {
    if (!newSize || diff === 0) return;
    setChangeError("");
    setLoading(true);
    try {
      const res = await fetch("/api/shipping/change-size", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offerId, size: newSize }),
      });
      const json = await res.json();
      if (!res.ok) {
        setChangeError(json.error ?? "変更できませんでした");
        setLoading(false);
        return;
      }
      if (json.url) {
        window.location.href = json.url;
        return;
      }
      setChanging(false);
      setNewSize(null);
      setLoading(false);
      router.refresh();
    } catch {
      setChangeError("通信に失敗しました。もう一度お試しください");
      setLoading(false);
    }
  }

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

  const sizeLabel = SHIPPING_SIZES.find((s) => s.key === myShipment?.size)?.label ?? "";
  const changePanel =
    paid && !iShipped ? (
      <div className="mt-4 border-t border-hairline pt-3">
        {!changing ? (
          <div className="flex items-center justify-between">
            <p className="text-xs text-subtle">
              {sizeLabel} ・ {yen(currentTotal)}
            </p>
            <button type="button" onClick={() => { setChanging(true); setNewSize(null); setChangeError(""); }} className="rounded-full bg-gold px-4 py-2 text-xs font-medium text-on-gold transition hover:bg-gold/90">
              サイズを変更する
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-subtle">発送の前だけ変更できます。変更すると、いまのQRコードは使えなくなります。</p>
            {SHIPPING_SIZES.map((s) => {
              const f = calcFees(s.key)!;
              const isCurrent = s.key === myShipment?.size;
              return (
                <label key={s.key} className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-sm ${isCurrent ? "opacity-50" : "cursor-pointer"} ${newSize === s.key ? "border-gold bg-gold-soft" : "border-hairline"}`}>
                  <span className="flex items-center gap-2">
                    <input type="radio" name="newsize" disabled={isCurrent} checked={newSize === s.key} onChange={() => setNewSize(s.key)} />
                    <span className="text-ink">{s.label}{isCurrent ? "（いま）" : ""}</span>
                  </span>
                  <span className="text-ink">{yen(f.total)}</span>
                </label>
              );
            })}
            {newFees && diff !== 0 && (
              <div className="rounded-xl bg-neutral-50 px-3 py-2 text-sm">
                <div className="flex justify-between text-subtle"><span>いまのお支払い</span><span>{yen(currentTotal)}</span></div>
                <div className="flex justify-between text-subtle"><span>変更後の合計</span><span>{yen(newFees.total)}</span></div>
                <div className="mt-1 flex justify-between border-t border-hairline pt-1 font-medium text-ink">
                  <span>{diff > 0 ? "追加でお支払い" : "差額を返金"}</span>
                  <span>{yen(Math.abs(diff))}</span>
                </div>
              </div>
            )}
            {changeError && <p className="text-xs text-red-500">{changeError}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => setChanging(false)} className="flex-1 rounded-full border border-hairline py-2.5 text-sm text-subtle hover:bg-neutral-50">やめる</button>
              <button type="button" onClick={handleChangeSize} disabled={!newSize || loading} className="flex-1 rounded-full bg-gold py-2.5 text-sm font-medium text-on-gold disabled:opacity-50">
                {loading ? "処理中…" : diff > 0 ? `${yen(diff)}を支払って変更` : diff < 0 ? "変更して返金を受ける" : "サイズを選んでください"}
              </button>
            </div>
            {diff < 0 && <p className="text-xs text-subtle">返金は、カードに戻るまで、数日かかることがあります。</p>}
          </div>
        )}
      </div>
    ) : null;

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
              <p className="text-xs text-subtle">
                あなたのレベル：Lv.{level.level}（今日の匿名配送：{level.usedToday} / {level.dailyLimit}回）
              </p>
              {level.remainingToday <= 0 && (
                <p className="rounded-xl bg-neutral-50 px-3 py-2 text-xs leading-relaxed text-subtle">
                  今日は、匿名配送を使える回数に達しました。日本時間の0時をすぎると、また支払えます。
                </p>
              )}
              {error && <p className="text-sm text-red-500">{error}</p>}

              <button
                type="button"
                onClick={handlePay}
                disabled={loading || level.remainingToday <= 0}
                className="rounded-full bg-gold py-3 text-sm font-medium text-on-gold transition hover:bg-gold/90 disabled:opacity-50"
              >
                {loading ? "決済画面を開いています…" : `${yen(fees.total)}を支払う`}
              </button>
              <p className="text-xs leading-relaxed text-subtle">
                カード決済は Stripe で安全に行われます。2人ともお支払いが終わると、QRコードが表示されます。
              </p>
            </div>
          )}
          {changePanel}
        </div>
      )}
    </div>
  );
}
