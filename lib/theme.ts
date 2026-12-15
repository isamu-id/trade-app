export const THEME_KEY = "kaecco-theme";
export const DEFAULT_COLOR = "#b8860b";

export type TextMode = "auto" | "white" | "dark";

export const PRESET_COLORS: { name: string; hex: string }[] = [
  { name: "ゴールド", hex: "#b8860b" },
  { name: "黄金色", hex: "#e6b422" },
  { name: "若草色", hex: "#c3d825" },
  { name: "萌黄色", hex: "#aacf53" },
  { name: "若竹色", hex: "#68be8d" },
  { name: "抹茶色", hex: "#c5c56a" },
  { name: "浅葱色", hex: "#00a3af" },
  { name: "藍色", hex: "#165e83" },
  { name: "藤色", hex: "#bbbcde" },
  { name: "撫子色", hex: "#dc9fb4" },
  { name: "山吹色", hex: "#f8b500" },
  { name: "茜色", hex: "#b7282e" },
];

export type ThemeValues = { gold: string; soft: string; ink: string; on: string };

// 選んだ色から、画面で使う4つの色を作る。
// 画面の初期表示用スクリプトにそのまま埋め込むので、この関数は外の部品に頼らない。
export function computeTheme(hex: string, mode: string): ThemeValues {
  const base = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const lum = (c: number[]) => {
    const f = (v: number) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const ratio = (a: number[], b: number[]) => {
    const x = lum(a);
    const y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const shade = (c: number[], t: number) => c.map((v) => Math.round(v * (1 - t)));
  const str = (c: number[]) => c.join(" ");

  const soft = base.map((v) => Math.round(v * 0.06 + 255 * 0.94));
  const white = [255, 255, 255];

  // 淡い背景や白い背景の上に置く文字の色（読みにくいときは濃くする）
  let ink = base;
  if (hex.toLowerCase() !== "#b8860b") {
    let t = 0;
    while (ratio(ink, soft) < 4.5 && t < 0.9) {
      t += 0.05;
      ink = shade(base, t);
    }
  }

  // メインカラーのボタンの上に置く文字の色
  const dark = shade(base, 0.6);
  let on = white;
  if (mode === "dark") on = dark;
  else if (mode === "auto" && ratio(white, base) < 3) on = dark;

  return { gold: str(base), soft: str(soft), ink: str(ink), on: str(on) };
}

export function applyTheme(hex: string, mode: TextMode) {
  const v = computeTheme(hex, mode);
  const style = document.documentElement.style;
  style.setProperty("--color-gold", v.gold);
  style.setProperty("--color-gold-soft", v.soft);
  style.setProperty("--color-gold-ink", v.ink);
  style.setProperty("--color-on-gold", v.on);
}

export function resetTheme() {
  const style = document.documentElement.style;
  ["--color-gold", "--color-gold-soft", "--color-gold-ink", "--color-on-gold"].forEach((k) =>
    style.removeProperty(k)
  );
}

export function readSavedTheme(): { color: string; mode: TextMode } | null {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (!raw) return null;
    if (/^#[0-9a-fA-F]{6}$/.test(raw)) return { color: raw, mode: "auto" }; // 旧形式
    const v = JSON.parse(raw);
    if (v && /^#[0-9a-fA-F]{6}$/.test(v.c)) {
      return { color: v.c, mode: v.t === "white" || v.t === "dark" ? v.t : "auto" };
    }
  } catch {}
  return null;
}

export function saveTheme(color: string, mode: TextMode) {
  try {
    if (color.toLowerCase() === DEFAULT_COLOR && mode === "auto") {
      localStorage.removeItem(THEME_KEY);
    } else {
      localStorage.setItem(THEME_KEY, JSON.stringify({ c: color.toLowerCase(), t: mode }));
    }
  } catch {}
}

// 画面を描く前に、保存済みの色を反映するスクリプト（色のちらつき防止）
export const THEME_SCRIPT = `(function(){try{var raw=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(!raw)return;var hex=raw,mode="auto";if(raw.charAt(0)!=="#"){var v=JSON.parse(raw);hex=v.c;mode=v.t==="white"||v.t==="dark"?v.t:"auto"}if(!/^#[0-9a-fA-F]{6}$/.test(hex))return;var t=(${computeTheme.toString()})(hex,mode);var s=document.documentElement.style;s.setProperty("--color-gold",t.gold);s.setProperty("--color-gold-soft",t.soft);s.setProperty("--color-gold-ink",t.ink);s.setProperty("--color-on-gold",t.on)}catch(e){}})();`;
