import LegalPage from "@/components/LegalPage";
import { SHIPPING_SIZES, SERVICE_FEE_RATE } from "@/lib/shipping/pricing";

export const metadata = { title: "特定商取引法に基づく表記｜kaecco" };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1 border-b border-hairline py-4 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-xs font-medium text-ink sm:text-sm">{label}</dt>
      <dd className="text-sm leading-relaxed text-subtle">{children}</dd>
    </div>
  );
}

export default function TokushohoPage() {
  const ratePercent = Math.round(SERVICE_FEE_RATE * 100);
  return (
    <LegalPage title="特定商取引法に基づく表記" updated="最終更新日：【更新日を入力】">
      <dl className="-mt-3 border-t border-hairline">
        <Row label="販売事業者">【運営者名（屋号または氏名）を入力】</Row>
        <Row label="運営責任者">【運営責任者名を入力】</Row>
        <Row label="所在地">【所在地を入力】</Row>
        <Row label="電話番号">【電話番号を入力】</Row>
        <Row label="メールアドレス">【メールアドレスを入力】</Row>
        <Row label="お問い合わせ">本サービスの「お問い合わせ」ページから</Row>
        <Row label="サービスの内容">
          利用者どうしが、物を交換するための場の提供。匿名配送を使う場合の、送料と手数料の決済の受け付け。
        </Row>
        <Row label="利用料金">
          本サービスの利用は、無料です。匿名配送を使うときだけ、次の料金がかかります。
          <br />送料（荷物のサイズによって決まります）
          <ul className="mt-1 ml-5 list-disc">
            {SHIPPING_SIZES.map((s) => (
              <li key={s.key}>
                {s.label}：{s.fee.toLocaleString()}円
              </li>
            ))}
          </ul>
          手数料：送料の{ratePercent}%（1円未満は切り上げ）
          <br />
          ※金額は、画面に表示される金額が、正式な金額です。税込みの表示です。
        </Row>
        <Row label="料金以外にかかる費用">インターネットの接続にかかる通信料は、利用者の負担です。</Row>
        <Row label="支払い方法">クレジットカード（決済代行会社 Stripe を通して、お支払いいただきます）</Row>
        <Row label="支払いの時期">匿名配送を使うとき、サイズを選んだあとの、決済の時点で、すぐにお支払いが確定します。</Row>
        <Row label="サービスの提供の時期">お互いのお支払いが終わると、すぐに、発送用のQRコードが表示されます。</Row>
        <Row label="キャンセル・返金">
          どちらかが発送するまでは、取引の画面の「取引をやめる」から、取引を中止できます。中止したときは、相手のお支払いは全額、中止した人のお支払いは送料の分が返金されます。中止した人が支払った運営者の手数料は、返金されません。どちらかが発送したあとは、取引を中止できません。発送の前に、荷物のサイズを変えたときは、差額を、追加で支払うか、返金します。
          <br />【発送されなかった場合などの、返金のルールを入力】
          <br />返金にかかる決済手数料は、返金されないことがあります。
        </Row>
        <Row label="動作環境">最新のバージョンの、Safari、Chrome、Edge などのブラウザ</Row>
        <Row label="物の交換について">
          交換する物は、利用者が出品する物です。運営者は、商品の売り主や、買い主にはなりません。商品についての責任は、出品した利用者が負います。
        </Row>
      </dl>
    </LegalPage>
  );
}
