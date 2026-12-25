// 出品するときに選ぶ「配送形式」
export type ShippingType = "anonymous" | "standard" | "both";

export const SHIPPING_TYPE_OPTIONS: { value: ShippingType; label: string; hint: string }[] = [
  { value: "anonymous", label: "匿名配送のみ", hint: "住所を知らせずに発送する方法だけで取引します" },
  { value: "both", label: "どちらでもOK", hint: "匿名配送でも、自分で発送でも取引できます" },
  { value: "standard", label: "一般配送のみ", hint: "自分で発送する方法だけで取引します" },
];

export function shippingTypeLabel(t: string | null | undefined): string {
  return SHIPPING_TYPE_OPTIONS.find((o) => o.value === t)?.label ?? "どちらでもOK";
}

export function normalizeShippingType(t: string | null | undefined): ShippingType {
  return t === "anonymous" || t === "standard" ? t : "both";
}

// 2つの商品の配送形式が、取引として成り立つか
export function isShippingCompatible(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = normalizeShippingType(a);
  const y = normalizeShippingType(b);
  return !((x === "anonymous" && y === "standard") || (x === "standard" && y === "anonymous"));
}

// 取引で実際に使う配送形式（どちらかが「のみ」なら、それに合わせる）
export function effectiveShippingType(a: string | null | undefined, b: string | null | undefined): ShippingType {
  const x = normalizeShippingType(a);
  const y = normalizeShippingType(b);
  if (x === "anonymous" || y === "anonymous") return "anonymous";
  if (x === "standard" || y === "standard") return "standard";
  return "both";
}
