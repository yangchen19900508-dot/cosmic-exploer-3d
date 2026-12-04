import React, { useEffect, useRef } from 'react';

interface FireworksOverlayProps {
  burstKey: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

/**
 * 闯关答对 & 勋章解锁专属全屏星空烟花特效
 */
export const FireworksOverlay: React.FC<FireworksOverlayProps> = ({ burstKey }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (burstKey === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    const palette = ['#38bdf8', '#fbbf24', '#f472b6', '#34d399', '#a78bfa', '#ffffff'];
    const sparks: Spark[] = [];

    const spawnBurst = (cx: number, cy: number, count: number) => {
      const mainCol = palette[Math.floor(Math.random() * palette.length)];
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const speed = 2.2 + Math.random() * 6.5;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          life: 0,
          maxLife: 46 + Math.random() * 34,
          color: Math.random() < 0.7 ? mainCol : palette[Math.floor(Math.random() * palette.length)],
          size: 1.8 + Math.random() * 2.6,
        });
      }
    };

    // 连续 4 朵绚丽星空烟花
    spawnBurst(w * 0.32, h * 0.34, 48);
    const t1 = window.setTimeout(() => spawnBurst(w * 0.68, h * 0.3, 52), 240);
    const t2 = window.setTimeout(() => spawnBurst(w * 0.5, h * 0.24, 60), 500);
    const t3 = window.setTimeout(() => spawnBurst(w * 0.42, h * 0.46, 44), 760);

    let rafId = 0;
    let frame = 0;

    const tick = () => {
      frame++;
      ctx.clearRect(0, 0, w, h);

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life++;
        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        s.vx *= 0.972;
        s.vy = s.vy * 0.972 + 0.085;
        s.x += s.vx;
        s.y += s.vy;

        const alpha = Math.max(0, 1 - s.life / s.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * alpha + 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (sparks.length > 0 || frame < 90) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      ctx.clearRect(0, 0, w, h);
    };
  }, [burstKey]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-50 pointer-events-none w-full h-full"
    />
  );
};
