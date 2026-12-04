import React, { useEffect, useRef, useState } from 'react';

interface WarpTransitionOverlayProps {
  active: boolean;
  label: string;
  onMidpoint: () => void;
  onComplete: () => void;
}

/**
 * 曲速跃迁过场动画遮罩：
 * - 优先尝试播放 public/assets/videos/warp_transition.mp4（可无缝接入 Google Flow 生成视频）
 * - 默认使用高性能 60fps Canvas2D 超光速星光隧道 + 虫洞闪光动画
 * - 使用 ref 锁定回调，防止中点切换场景引发父组件重渲染时取消定时器导致卡死
 */
export const WarpTransitionOverlay: React.FC<WarpTransitionOverlayProps> = ({
  active,
  label,
  onMidpoint,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [useExternalVideo, setUseExternalVideo] = useState(false);

  const onMidpointRef = useRef(onMidpoint);
  const onCompleteRef = useRef(onComplete);
  onMidpointRef.current = onMidpoint;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!active) return;

    let cancelled = false;

    // 探测是否存在外部 Google Flow 跃迁视频
    fetch('./assets/videos/warp_transition.mp4', { method: 'HEAD' })
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.headers.get('content-type')?.includes('video')) {
          setUseExternalVideo(true);
        } else {
          setUseExternalVideo(false);
        }
      })
      .catch(() => {
        if (!cancelled) setUseExternalVideo(false);
      });

    const midTimer = window.setTimeout(() => {
      onMidpointRef.current();
    }, 760);

    const endTimer = window.setTimeout(() => {
      onCompleteRef.current();
    }, 1480);

    return () => {
      cancelled = true;
      window.clearTimeout(midTimer);
      window.clearTimeout(endTimer);
    };
  }, [active]);

  // 内置超光速星光隧道 Canvas 渲染
  useEffect(() => {
    if (!active || useExternalVideo) return;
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

    const cx = w / 2;
    const cy = h / 2;
    const starCount = 240;
    const colors = ['#38bdf8', '#93c5fd', '#ffffff', '#c084fc', '#fde68a'];
    const stars = Array.from({ length: starCount }, () => ({
      angle: Math.random() * Math.PI * 2,
      z: Math.random() * 1 + 0.05,
      speed: 0.025 + Math.random() * 0.04,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    const startTime = performance.now();
    let rafId = 0;

    const render = (now: number) => {
      const elapsed = (now - startTime) / 1480; // 0 -> 1
      const accel = Math.sin(Math.min(1, elapsed) * Math.PI);

      ctx.fillStyle = `rgba(2, 5, 16, ${0.32 - accel * 0.14})`;
      ctx.fillRect(0, 0, w, h);

      // 中心虫洞光晕
      const grad = ctx.createRadialGradient(
        cx,
        cy,
        4,
        cx,
        cy,
        Math.max(w, h) * (0.28 + accel * 0.35),
      );
      grad.addColorStop(0, `rgba(224, 242, 254, ${0.25 + accel * 0.65})`);
      grad.addColorStop(0.28, `rgba(56, 189, 248, ${0.15 + accel * 0.35})`);
      grad.addColorStop(0.65, `rgba(139, 92, 246, ${0.08 + accel * 0.16})`);
      grad.addColorStop(1, 'rgba(2, 5, 16, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      for (const s of stars) {
        const prevZ = s.z;
        s.z -= s.speed * (0.7 + accel * 2.8);
        if (s.z <= 0.02) {
          s.z = 1;
          s.angle = Math.random() * Math.PI * 2;
          continue;
        }
        const maxR = Math.hypot(cx, cy) * 1.15;
        const r1 = (1 - prevZ) * maxR;
        const r2 = (1 - s.z) * maxR;

        const x1 = cx + Math.cos(s.angle) * r1;
        const y1 = cy + Math.sin(s.angle) * r1;
        const x2 = cx + Math.cos(s.angle) * r2;
        const y2 = cy + Math.sin(s.angle) * r2;

        ctx.strokeStyle = s.color;
        ctx.lineWidth = Math.max(1, (1 - s.z) * 3.2);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // 跃迁中点白光闪耀掩盖场景切换，丝滑无跳变
      const flash = Math.exp(-Math.pow((elapsed - 0.52) * 8.5, 2));
      if (flash > 0.02) {
        ctx.fillStyle = `rgba(230, 246, 255, ${flash * 0.92})`;
        ctx.fillRect(0, 0, w, h);
      }

      if (elapsed < 1) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [active, useExternalVideo]);

  if (!active) return null;

  return (
    <div className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center">
      {useExternalVideo ? (
        <video
          src="./assets/videos/warp_transition.mp4"
          autoPlay
          muted
          playsInline
          className="w-full h-full object-cover"
        />
      ) : (
        <canvas ref={canvasRef} className="w-full h-full" />
      )}

      <div className="absolute bottom-14 left-1/2 -translate-x-1/2 px-6 py-2.5 rounded-full glass-panel border-sky-300/60 text-sky-100 text-sm font-bold tracking-wider shadow-2xl shadow-sky-400/30 animate-pulse">
        🚀 {label}
      </div>
    </div>
  );
};
