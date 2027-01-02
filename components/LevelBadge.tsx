// レベルのバッジ。レベルに応じて、色とアイコンが変わる
// Lv.1〜2：灰色の盾 / Lv.3〜4：緑のチェック入りの盾 / Lv.5〜9：紫のメダル / Lv.10以上：金色の王冠
type Tier = { bg: string; fg: string; icon: React.ReactNode };

function tierOf(level: number): Tier {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (level >= 10) {
    return {
      bg: "#FAEEDA",
      fg: "#633806",
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" {...common} aria-hidden="true">
          <path d="M12 6l4 6l5 -4l-2 10h-14l-2 -10l5 4z" />
        </svg>
      ),
    };
  }
  if (level >= 5) {
    return {
      bg: "#EEEDFE",
      fg: "#3C3489",
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" {...common} aria-hidden="true">
          <path d="M12 9m-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0" />
          <path d="M12 15l3.4 5.89l1.598 -3.233l3.598 .232l-3.4 -5.889" />
          <path d="M6.802 12l-3.4 5.89l3.598 -.233l1.598 3.232l3.4 -5.889" />
        </svg>
      ),
    };
  }
  if (level >= 3) {
    return {
      bg: "#E1F5EE",
      fg: "#085041",
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" {...common} aria-hidden="true">
          <path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3" />
          <path d="M9 12l2 2l4 -4" />
        </svg>
      ),
    };
  }
  return {
    bg: "#EFEFEF",
    fg: "#444444",
    icon: (
      <svg width="14" height="14" viewBox="0 0 24 24" {...common} aria-hidden="true">
        <path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3" />
      </svg>
    ),
  };
}

export default function LevelBadge({ level }: { level: number }) {
  const t = tierOf(level);
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full py-[3px] pl-2 pr-2.5 text-xs font-medium leading-snug"
      style={{ backgroundColor: t.bg, color: t.fg }}
      aria-label={`レベル${level}`}
    >
      {t.icon}Lv.{level}
    </span>
  );
}
