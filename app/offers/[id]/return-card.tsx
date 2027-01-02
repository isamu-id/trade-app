"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import Spinner from "@/components/Spinner";

export type ReturnData = {
  id: string;
  status: string; // requested / disputed / agreed / paid / completed / withdrawn
  reason: string;
  claimantId: string;
  defendantId: string;
  totalFee: number | null;
} | null;

export type ReturnShipment = {
  id: string;
  senderId: string;
  recipientId: string;
  status: string; // awaiting_payment / qr_issued / shipped / received
  qrPayload: string | null;
  shippingFee: number;
};

const yen = (n: number) => `${n.toLocaleString()}円`;
const ACTIVE = ["requested", "disputed", "agreed", "paid"];

// 商品にトラブルがあったときの、返品の手続きのカード
export default function ReturnCard({
  offerId,
  myId,
  canClaim,
  ret,
  shipments,
}: {
  offerId: string;
  myId: string;
  canClaim: boolean; // 「トラブルを申告する」を出してよいか
  ret: ReturnData;
  shipments: ReturnShipment[];
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [reason, setReason] = useState("");

  const active = !!ret && ACTIVE.includes(ret.status);

  // 相手の操作が、こちらの画面にも反映されるように、10秒ごとに更新する
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), 10000);
    return () => clearInterval(t);
  }, [active, router]);

  async function call(action: string, extra: Record<string, unknown> = {}) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/trade/return", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offerId, action, ...extra }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "うまくいきませんでした。もう一度お試しください。");
        setLoading(false);
        return false;
      }
      setLoading(false);
      router.refresh();
      return true;
    } catch {
      setError("通信に失敗しました。もう一度お試しください。");
      setLoading(false);
      return false;
    }
  }

  async function handlePay() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/trade/return/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offerId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        setError(data.error ?? "お支払いの画面を開けませんでした");
        setLoading(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("通信に失敗しました。もう一度お試しください。");
      setLoading(false);
    }
  }

  const btnPrimary =
    "flex w-full items-center justify-center gap-2 rounded-full bg-gold py-2.5 text-sm font-medium text-on-gold transition hover:bg-gold/90 disabled:opacity-50";
  const btnGhost =
    "flex w-full items-center justify-center gap-2 rounded-full border border-hairline py-2.5 text-sm text-subtle transition hover:bg-neutral-50 disabled:opacity-50";

  // ---- まだ申告がないとき ----
  if (!ret || ret.status === "withdrawn") {
    if (!canClaim) return null;
    return (
      <div className="rounded-2xl border border-hairline px-4 py-3">
        {!showForm ? (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="w-full text-center text-xs text-subtle underline-offset-2 hover:text-gold-ink hover:underline"
          >
            届いた商品にトラブルがありますか？
          </button>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium text-ink">商品のトラブルを申告する</p>
            <p className="text-xs leading-relaxed text-subtle">
              相手が同意すると、お互いに相手の商品を返品して、この交換をキャンセルします。返品の送料は、商品に問題があった側が払います。「受け取りました」を押したあとは、申告できません。
            </p>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
              rows={4}
              placeholder="どんなトラブルか、書いてください（例：説明になかった傷があった）"
              className="w-full resize-none rounded-xl border border-hairline bg-white px-3 py-2.5 text-sm text-ink outline-none focus:border-gold"
            />
            {error && <p className="text-sm text-red-500">{error}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => { setShowForm(false); setError(""); }} disabled={loading} className={btnGhost}>
                やめる
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={async () => {
                  if (!window.confirm("商品のトラブルを申告しますか？\n相手に知らされます。")) return;
                  const ok = await call("claim", { reason });
                  if (ok) { setShowForm(false); setReason(""); }
                }}
                className={btnPrimary}
              >
                {loading && <Spinner />}
                申告する
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---- 返品が終わったとき ----
  if (ret.status === "completed") {
    return (
      <div className="rounded-2xl bg-neutral-50 px-4 py-4 text-center">
        <p className="text-sm font-medium text-ink">返品が完了しました</p>
        <p className="mt-1 text-xs text-subtle">お互いの返品が終わり、この交換はキャンセルされました。</p>
      </div>
    );
  }

  // ---- 手続き中 ----
  const iAmClaimant = ret.claimantId === myId;
  const iAmDefendant = ret.defendantId === myId;
  const myOut = shipments.find((s) => s.senderId === myId) ?? null; // 自分が返送する荷物
  const myIn = shipments.find((s) => s.recipientId === myId) ?? null; // 自分に返ってくる荷物

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-hairline px-4 py-4">
      <p className="text-sm font-medium text-ink">商品のトラブル・返品</p>

      <div className="rounded-xl bg-neutral-50 px-3 py-2.5">
        <p className="text-xs text-subtle">{iAmClaimant ? "あなたが申告した内容" : "相手が申告した内容"}</p>
        <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{ret.reason}</p>
      </div>

      {ret.status === "requested" && iAmDefendant && (
        <>
          <p className="text-xs leading-relaxed text-subtle">
            同意すると、お互いに相手の商品を返品して、この交換をキャンセルします。返品の送料は、商品に問題があった側（あなた）が払います。同意しないときは、運営者が内容を確認します。
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => { if (window.confirm("同意しますか？\n返品の送料は、あなたがお支払いします。")) call("agree"); }}
              className={btnPrimary}
            >
              {loading && <Spinner />}
              同意して返品する
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => { if (window.confirm("同意しませんか？\n運営者が、内容を確認します。")) call("disagree"); }}
              className={btnGhost}
            >
              同意しない
            </button>
          </div>
        </>
      )}

      {ret.status === "requested" && iAmClaimant && (
        <p className="text-xs text-subtle">相手の返事を待っています…</p>
      )}

      {ret.status === "disputed" && (
        <p className="text-xs leading-relaxed text-subtle">相手が返品に同意しませんでした。運営者が、内容を確認します。しばらくお待ちください。</p>
      )}

      {ret.status === "agreed" && iAmDefendant && (
        <>
          <p className="text-xs leading-relaxed text-subtle">
            返品に同意しました。返品の送料{ret.totalFee ? `（お互いの返送の分、合計 ${yen(ret.totalFee)}）` : ""}を、お支払いください。お支払いが終わると、返品用のQRコードが表示されます。
          </p>
          <button type="button" onClick={handlePay} disabled={loading} className={btnPrimary}>
            {loading && <Spinner />}
            {ret.totalFee ? `${yen(ret.totalFee)}を支払う` : "支払う"}
          </button>
        </>
      )}

      {ret.status === "agreed" && iAmClaimant && (
        <p className="text-xs leading-relaxed text-subtle">相手が返品に同意しました。相手が返品の送料を支払うと、返品用のQRコードが表示されます。</p>
      )}

      {ret.status === "paid" && (
        <div className="flex flex-col gap-4">
          {myOut && (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-hairline px-3 py-4">
              <p className="text-sm font-medium text-ink">あなたが返送する荷物</p>
              {myOut.status === "qr_issued" && myOut.qrPayload ? (
                <>
                  <div className="rounded-xl bg-white p-3"><QRCodeSVG value={myOut.qrPayload} size={160} /></div>
                  <p className="text-center text-[11px] text-subtle">仮のQRコードです（本番では、ヤマト運輸のQRコードに切り替わります）</p>
                  <p className="text-center text-xs leading-relaxed text-subtle">
                    受け取った商品を持って、コンビニやヤマトの営業所で、このQRコードを使って送り返してください。
                  </p>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => { if (window.confirm("QRコードで返送を済ませましたか？\n返送済みにすると、取り消しはできません。")) call("ship"); }}
                    className={btnPrimary}
                  >
                    {loading && <Spinner />}
                    返送しました
                  </button>
                </>
              ) : myOut.status === "awaiting_payment" ? (
                <p className="text-xs text-subtle">QRコードを準備しています…</p>
              ) : (
                <p className="text-xs text-subtle">返送しました。相手の受け取りを待っています。</p>
              )}
            </div>
          )}

          {myIn && (
            <div className="rounded-xl border border-hairline px-3 py-4 text-center">
              <p className="text-sm font-medium text-ink">あなたに返ってくる荷物</p>
              {myIn.status === "shipped" ? (
                <div className="mt-2 flex flex-col gap-2">
                  <p className="text-xs text-subtle">返送されました。届いたら、中身を確認して、ボタンを押してください。</p>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => { if (window.confirm("返品の荷物を受け取りましたか？\n取り消しはできません。")) call("receive"); }}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-green-500 py-2.5 text-sm font-medium text-white transition hover:bg-green-500/90 disabled:opacity-50"
                  >
                    {loading && <Spinner />}
                    返品を受け取りました
                  </button>
                </div>
              ) : myIn.status === "received" ? (
                <p className="mt-1 text-xs text-green-600">受け取りを確認しました。</p>
              ) : (
                <p className="mt-1 text-xs text-subtle">相手の返送を待っています…</p>
              )}
            </div>
          )}
        </div>
      )}

      {error && <p className="text-sm text-red-500">{error}</p>}

      {iAmClaimant && ["requested", "disputed", "agreed"].includes(ret.status) && (
        <button
          type="button"
          disabled={loading}
          onClick={() => { if (window.confirm("申告を取り下げますか？\n取引は、そのまま続きます。")) call("withdraw"); }}
          className="text-center text-xs text-subtle underline-offset-2 hover:text-gold-ink hover:underline disabled:opacity-50"
        >
          申告を取り下げる
        </button>
      )}
    </div>
  );
}
