// 匿名配送の料金表
// ※ いまは仮の金額です。ヤマト運輸との契約が決まったら、ここだけ書き換えてください。

export type ShippingSizeKey = "neko" | "compact" | "s60" | "s80" | "s100" | "s120";

export const SHIPPING_SIZES: {
  key: ShippingSizeKey;
  label: string;
  hint: string;
  fee: number; // 送料（円）
}[] = [
  { key: "neko", label: "ネコポス", hint: "A4・厚さ3cm以内・1kg以内", fee: 210 },
  { key: "compact", label: "宅急便コンパクト", hint: "専用BOXに入るサイズ", fee: 450 },
  { key: "s60", label: "宅急便 60サイズ", hint: "3辺の合計60cm以内・2kgまで", fee: 750 },
  { key: "s80", label: "宅急便 80サイズ", hint: "3辺の合計80cm以内・5kgまで", fee: 850 },
  { key: "s100", label: "宅急便 100サイズ", hint: "3辺の合計100cm以内・10kgまで", fee: 1050 },
  { key: "s120", label: "宅急便 120サイズ", hint: "3辺の合計120cm以内・15kgまで", fee: 1250 },
];

// kaecco の手数料の割合（送料に対して）
export const SERVICE_FEE_RATE = 0.1;

export function calcFees(size: ShippingSizeKey) {
  const found = SHIPPING_SIZES.find((s) => s.key === size);
  if (!found) return null;
  const shippingFee = found.fee;
  const serviceFee = Math.ceil(shippingFee * SERVICE_FEE_RATE);
  return { shippingFee, serviceFee, total: shippingFee + serviceFee, label: found.label };
}

// 発送の期限（QRコードを出してから）
export const SHIP_DEADLINE_DAYS = 3;
