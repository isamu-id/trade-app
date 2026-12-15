export const THEME_KEY = "kaecco-theme";
export const DEFAULT_COLOR = "#b8860b";

export const PRESET_COLORS: { name: string; hex: string }[] = [
  { name: "ゴールド", hex: "#b8860b" },
  { name: "ブルー", hex: "#2563eb" },
  { name: "グリーン", hex: "#15803d" },
  { name: "レッド", hex: "#dc2626" },
  { name: "ピンク", hex: "#db2777" },
  { name: "パープル", hex: "#7c3aed" },
  { name: "オレンジ", hex: "#ea580c" },
  { name: "ティール", hex: "#0d9488" },
  { name: "ブラック", hex: "#1f2937" },
];

function toRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

// 白い文字が読める濃さかどうか（明るすぎる色は不可）
export function isReadableColor(hex: string): boolean {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance <= 0.35;
}

// 画面の色を切り替える（保存はしない）
export function applyThemeColor(hex: string) {
  const [r, g, b] = toRgb(hex);
  const soft = (c: number) => Math.round(c * 0.06 + 255 * 0.94);
  const style = document.documentElement.style;
  style.setProperty("--color-gold", `${r} ${g} ${b}`);
  style.setProperty("--color-gold-soft", `${soft(r)} ${soft(g)} ${soft(b)}`);
}

export function resetThemeColor() {
  const style = document.documentElement.style;
  style.removeProperty("--color-gold");
  style.removeProperty("--color-gold-soft");
}
