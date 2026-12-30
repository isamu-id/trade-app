"use client";

import { useEffect, useRef, useState } from "react";

const COLORS = ["#FF5C8A", "#FFC83D", "#2EC4B6", "#7B61FF", "#B8860B", "#FF8A3D", "#3DA5FF", "#58D68D"];

type Particle = {
  x: number; y: number; vx: number; vy: number; w: number; h: number;
  c: string; r: number; vr: number; ph: number; fl: number; d: number;
};

function CrackerLeft() {
  return (
    <svg width="104" height="104" viewBox="0 0 72 72" aria-hidden="true">
      <g strokeLinejoin="round" strokeLinecap="round">
        <polygon points="12,19 60,19 36,66" fill="#FFD6E3" stroke="#FFD6E3" strokeWidth="5" />
        <path d="M20 30 L52 30" stroke="#FF9EBB" strokeWidth="3.2" />
        <path d="M25 41 L47 41" stroke="#FFD25E" strokeWidth="3.2" />
        <path d="M30 52 L42 52" stroke="#6FD3C3" strokeWidth="3.2" />
        <circle cx="26" cy="35.5" r="1.5" fill="#fff" /><circle cx="36" cy="35.5" r="1.5" fill="#fff" /><circle cx="46" cy="35.5" r="1.5" fill="#fff" />
        <circle cx="31" cy="46.5" r="1.4" fill="#fff" /><circle cx="41" cy="46.5" r="1.4" fill="#fff" />
        <ellipse cx="36" cy="19" rx="26" ry="7" fill="#FF9EBB" />
        <ellipse cx="36" cy="19" rx="21" ry="4.6" fill="#7a3550" />
        <path d="M22 14 q-8 -6 -4 -13" stroke="#6FD3C3" strokeWidth="2.6" fill="none" />
        <path d="M36 12 q4 -8 -1 -11" stroke="#FFD25E" strokeWidth="2.6" fill="none" />
        <path d="M50 14 q8 -6 4 -13" stroke="#B9A7FF" strokeWidth="2.6" fill="none" />
      </g>
      <path d="M63 8 l1.6 3.4 3.4 1.6 -3.4 1.6 -1.6 3.4 -1.6 -3.4 -3.4 -1.6 3.4 -1.6z" fill="#FFD25E" />
    </svg>
  );
}

function CrackerRight() {
  return (
    <svg width="104" height="104" viewBox="0 0 72 72" aria-hidden="true">
      <g strokeLinejoin="round" strokeLinecap="round">
        <polygon points="12,19 60,19 36,66" fill="#C9F0E4" stroke="#C9F0E4" strokeWidth="5" />
        <path d="M20 30 L52 30" stroke="#7fd9c0" strokeWidth="3.2" />
        <path d="M25 41 L47 41" stroke="#B9A7FF" strokeWidth="3.2" />
        <path d="M30 52 L42 52" stroke="#FFB27A" strokeWidth="3.2" />
        <circle cx="26" cy="35.5" r="1.5" fill="#fff" /><circle cx="36" cy="35.5" r="1.5" fill="#fff" /><circle cx="46" cy="35.5" r="1.5" fill="#fff" />
        <circle cx="31" cy="46.5" r="1.4" fill="#fff" /><circle cx="41" cy="46.5" r="1.4" fill="#fff" />
        <ellipse cx="36" cy="19" rx="26" ry="7" fill="#7fd9c0" />
        <ellipse cx="36" cy="19" rx="21" ry="4.6" fill="#2f5f55" />
        <path d="M22 14 q-8 -6 -4 -13" stroke="#FF9EBB" strokeWidth="2.6" fill="none" />
        <path d="M36 12 q4 -8 -1 -11" stroke="#FFD25E" strokeWidth="2.6" fill="none" />
        <path d="M50 14 q8 -6 4 -13" stroke="#B9A7FF" strokeWidth="2.6" fill="none" />
      </g>
      <path d="M9 8 l1.6 3.4 3.4 1.6 -3.4 1.6 -1.6 3.4 -1.6 -3.4 -3.4 -1.6 3.4 -1.6z" fill="#FFD25E" />
    </svg>
  );
}

// 取引が完了したときのお祝い（クラッカーと紙吹雪）
export default function TradeCompleteCelebration({
  onClose,
  onGoHome,
}: {
  onClose: () => void;
  onGoHome: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const [crackersVisible, setCrackersVisible] = useState(true);

  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setCrackersVisible(false);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // クラッカーが、ぽんと跳ねる
    leftRef.current?.animate?.(
      [
        { transform: "rotate(30deg) scale(1)" },
        { transform: "rotate(39deg) scale(1.2,0.88)" },
        { transform: "rotate(24deg) scale(0.94,1.1)" },
        { transform: "rotate(30deg) scale(1)" },
      ],
      { duration: 420, easing: "ease-out" }
    );
    rightRef.current?.animate?.(
      [
        { transform: "rotate(-30deg) scale(1)" },
        { transform: "rotate(-39deg) scale(1.2,0.88)" },
        { transform: "rotate(-24deg) scale(0.94,1.1)" },
        { transform: "rotate(-30deg) scale(1)" },
      ],
      { duration: 420, easing: "ease-out" }
    );

    const parts: Particle[] = [];
    const oy = h - 100;
    for (let i = 0; i < 170; i++) {
      const left = i % 2 === 0;
      const base = left ? -Math.PI / 2 + 0.55 : -Math.PI / 2 - 0.55;
      const ang = base + (Math.random() - 0.5) * 1.1;
      const sp = 7 + Math.random() * 10;
      parts.push({
        x: left ? 72 : w - 72,
        y: oy + Math.random() * 8,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        w: 6 + Math.random() * 8,
        h: 4 + Math.random() * 5,
        c: COLORS[i % COLORS.length],
        r: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 0.35,
        ph: Math.random() * 6.28,
        fl: 0.08 + Math.random() * 0.12,
        d: Math.random() * 200,
      });
    }

    const fadeTimer = setTimeout(() => setCrackersVisible(false), 3000);
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const el = t - start;
      ctx.clearRect(0, 0, w, h);
      let alive = false;
      for (const p of parts) {
        if (el < p.d) { alive = true; continue; }
        p.vx *= 0.965;
        p.vy += 0.2;
        if (p.vy > 3.4) p.vy = 3.4;
        p.x += p.vx + Math.sin(p.ph) * 0.6;
        p.y += p.vy;
        p.r += p.vr;
        p.ph += p.fl;
        const a = el < 3000 ? 1 : Math.max(0, 1 - (el - 3000) / 900);
        if (a > 0 && p.y < h + 20) alive = true;
        const flip = Math.abs(Math.sin(p.ph * 1.3));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.scale(1, 0.25 + flip * 0.75);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (el < 3950 && alive) {
        raf = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };
    raf = requestAnimationFrame(tick);

    return () => {
      clearTimeout(fadeTimer);
      cancelAnimationFrame(raf);
    };
  }, []);

  const crackerStyle = (deg: number): React.CSSProperties => ({
    position: "absolute",
    bottom: 2,
    transform: `rotate(${deg}deg)`,
    transformOrigin: "50% 90%",
    opacity: crackersVisible ? 1 : 0,
    transition: "opacity .6s ease",
    pointerEvents: "none",
  });

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 px-5">
      <div ref={leftRef} style={{ ...crackerStyle(30), left: 2 }}><CrackerLeft /></div>
      <div ref={rightRef} style={{ ...crackerStyle(-30), right: 2 }}><CrackerRight /></div>
      <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="取引が完了しました"
        className="relative w-full max-w-xs rounded-2xl bg-white p-6 text-center shadow-xl"
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gold text-on-gold">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
        </div>
        <p className="text-lg font-semibold text-ink">取引が完了しました</p>
        <p className="mt-1.5 text-sm leading-relaxed text-subtle">評価を送りました。ご利用ありがとうございました。</p>
        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-full bg-gold py-3 text-sm font-medium text-on-gold transition hover:bg-gold/90"
        >
          取引画面にもどる
        </button>
        <button
          type="button"
          onClick={onGoHome}
          className="mt-2 w-full rounded-full border border-hairline py-3 text-sm text-subtle transition hover:bg-neutral-50"
        >
          トップ画面にもどる
        </button>
      </div>
    </div>
  );
}
