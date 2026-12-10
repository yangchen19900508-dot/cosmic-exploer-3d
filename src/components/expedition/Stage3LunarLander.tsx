import React, { useEffect, useRef, useState } from 'react';
import { Flame, ArrowLeft, ArrowRight, RotateCcw, CheckCircle2 } from 'lucide-react';
import { speechEngine } from '../../utils/speechEngine';
import { audioEngine } from '../../utils/audioEngine';
import { PreLessonBriefing } from './PreLessonBriefing';

interface Stage3LunarLanderProps {
  onComplete: () => void;
}

/**
 * 第 3 关：真实 1/6g 月球南极反推软着陆手操小游戏
 * 同时支持电脑键盘（空格 / ↑ 反推，← / → 调姿）与 iPad 大尺寸触控按钮！
 */
export const Stage3LunarLander: React.FC<Stage3LunarLanderProps> = ({ onComplete }) => {
  const [showLesson, setShowLesson] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const controlsRef = useRef({ thrust: false, left: false, right: false });
  const simRef = useRef({
    x: 0.5, // 归一化 0~1
    y: 0.12, // 0 顶部 -> 0.84 地面
    vx: 0.035,
    vy: 0.02,
    fuel: 100,
    status: 'flying' as 'flying' | 'landed' | 'bounced',
    stars: Array.from({ length: 70 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.72,
      r: 0.8 + Math.random() * 1.6,
    })),
  });

  const [hud, setHud] = useState({
    altitude: 120,
    vSpeed: 0.5,
    fuel: 100,
    status: 'flying' as 'flying' | 'landed' | 'bounced',
    feedback: '按住【反推点火 / 空格键】轻点刹车，让落地速度小于 4.0 m/s 稳稳停进绿色靶心！',
  });

  const resetLander = () => {
    audioEngine.playClick();
    simRef.current = {
      ...simRef.current,
      x: 0.42 + Math.random() * 0.16,
      y: 0.12,
      vx: (Math.random() - 0.5) * 0.04,
      vy: 0.015,
      fuel: 100,
      status: 'flying',
    };
    setHud({
      altitude: 120,
      vSpeed: 0.5,
      fuel: 100,
      status: 'flying',
      feedback: '按住【反推点火 / 空格键】轻点刹车，让落地速度小于 4.0 m/s 稳稳停进绿色靶心！',
    });
  };

  // 键盘事件支持（桌面端体验超丝滑）
  useEffect(() => {
    if (showLesson) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        controlsRef.current.thrust = true;
      }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        controlsRef.current.left = true;
      }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        controlsRef.current.right = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        controlsRef.current.thrust = false;
      }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        controlsRef.current.left = false;
      }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        controlsRef.current.right = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [showLesson]);

  // 60fps 真实 1/6g 月球引力物理仿真与 Canvas 渲染
  useEffect(() => {
    if (showLesson) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const GROUND_Y = 0.84;
    const PAD_X_MIN = 0.36;
    const PAD_X_MAX = 0.64;

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const s = simRef.current;
      const c = controlsRef.current;

      if (s.status === 'flying') {
        // 月球 1/6g 舒缓重力加速度，适合 7-8 岁孩子直观操控反作用力
        const lunarGravity = 0.055;
        s.vy += lunarGravity * dt;

        if (c.thrust && s.fuel > 0) {
          s.vy -= 0.135 * dt;
          s.fuel = Math.max(0, s.fuel - 16 * dt);
        }
        if (c.left && s.fuel > 0) {
          s.vx -= 0.09 * dt;
          s.fuel = Math.max(0, s.fuel - 5 * dt);
        }
        if (c.right && s.fuel > 0) {
          s.vx += 0.09 * dt;
          s.fuel = Math.max(0, s.fuel - 5 * dt);
        }

        // 轻微水平阻尼，避免飘出屏幕
        s.vx *= 0.992;
        s.x = Math.max(0.08, Math.min(0.92, s.x + s.vx * dt));
        s.y += s.vy * dt;

        if (s.y < 0.06) {
          s.y = 0.06;
          s.vy = Math.max(0, s.vy);
        }

        // 触地检测
        if (s.y >= GROUND_Y) {
          s.y = GROUND_Y;
          const touchSpeedMs = Math.abs(s.vy * 42);
          const onPad = s.x >= PAD_X_MIN && s.x <= PAD_X_MAX;

          if (touchSpeedMs <= 4.3 && onPad) {
            s.status = 'landed';
            s.vx = 0;
            s.vy = 0;
            audioEngine.playVictoryFanfare();
            speechEngine.speak(
              'ep1_s3_success',
              '汪呜！完美软着陆！呦呦舰长稳稳停在南极靶心，快打开舱门去看看地球吧！',
              'ep1/ep1_s3_success.mp3',
              false,
            );
            setHud({
              altitude: 0,
              vSpeed: Number(touchSpeedMs.toFixed(1)),
              fuel: Math.round(s.fuel),
              status: 'landed',
              feedback: `🎉 完美软着陆！落地速度仅 ${touchSpeedMs.toFixed(1)} m/s（≤ 4.0 m/s），精准停进南极水冰靶心！`,
            });
          } else {
            s.status = 'bounced';
            audioEngine.playImpactExplosion(0.6);
            speechEngine.speak(
              'ep1_s3_crash',
              '咚！安全演习气囊弹出来接住我们啦！快靠近地面时轻轻点按反推引擎刹车，咱们再来一次！',
              'ep1/ep1_s3_crash.mp3',
              false,
            );
            const reason = !onPad
              ? '飞船偏出绿色靶心啦！用左右微调对准中间的绿色着陆平台！'
              : `落地速度 ${touchSpeedMs.toFixed(1)} m/s 偏快了一点，安全气囊已弹开！记得贴近地面时轻点反推刹车！`;
            setHud({
              altitude: 0,
              vSpeed: Number(touchSpeedMs.toFixed(1)),
              fuel: Math.round(s.fuel),
              status: 'bounced',
              feedback: `🛡️ ${reason}`,
            });
          }
        }
      }

      // 渲染月球南极实景 Canvas
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 深空背景
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#02050d');
      bg.addColorStop(0.8, '#0b1426');
      bg.addColorStop(1, '#1e293b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 闪烁星空
      ctx.fillStyle = '#e2e8f0';
      for (const st of s.stars) {
        ctx.globalAlpha = 0.5 + 0.4 * Math.sin(now * 0.002 + st.x * 20);
        ctx.beginPath();
        ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 背景远处的蔚蓝地球升起
      const earthX = w * 0.82;
      const earthY = h * 0.24;
      const earthR = Math.min(w, h) * 0.12;
      const earthGrad = ctx.createRadialGradient(
        earthX - earthR * 0.3,
        earthY - earthR * 0.3,
        earthR * 0.1,
        earthX,
        earthY,
        earthR,
      );
      earthGrad.addColorStop(0, '#7dd3fc');
      earthGrad.addColorStop(0.55, '#2563eb');
      earthGrad.addColorStop(1, '#0f172a');
      ctx.save();
      ctx.shadowBlur = 24;
      ctx.shadowColor = 'rgba(56, 189, 248, 0.55)';
      ctx.fillStyle = earthGrad;
      ctx.beginPath();
      ctx.arc(earthX, earthY, earthR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 月球灰白地形
      const gy = GROUND_Y * h + 16;
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, gy + 6);
      ctx.lineTo(w * 0.2, gy - 14);
      ctx.lineTo(w * PAD_X_MIN, gy);
      ctx.lineTo(w * PAD_X_MAX, gy);
      ctx.lineTo(w * 0.82, gy - 18);
      ctx.lineTo(w, gy + 4);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // 发光绿色南极靶心着陆坪
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 4;
      ctx.shadowBlur = 14;
      ctx.shadowColor = '#34d399';
      ctx.beginPath();
      ctx.moveTo(w * PAD_X_MIN, gy);
      ctx.lineTo(w * PAD_X_MAX, gy);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // 靶心文字提示
      ctx.fillStyle = '#6ee7b7';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🎯 南极水冰着陆靶心', w * 0.5, gy + 18);

      // 绘制呦呦的星际着陆器
      const lx = s.x * w;
      const ly = s.y * h;

      // 主反推火焰
      if (s.status === 'flying' && c.thrust && s.fuel > 0) {
        const flameH = 18 + Math.random() * 14;
        const fGrad = ctx.createLinearGradient(lx, ly + 14, lx, ly + 14 + flameH);
        fGrad.addColorStop(0, '#e0f2fe');
        fGrad.addColorStop(0.4, '#38bdf8');
        fGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = fGrad;
        ctx.beginPath();
        ctx.moveTo(lx - 9, ly + 14);
        ctx.lineTo(lx + 9, ly + 14);
        ctx.lineTo(lx, ly + 14 + flameH);
        ctx.closePath();
        ctx.fill();
      }

      // 弹跳气囊（安全试错彩蛋）
      if (s.status === 'bounced') {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(lx, ly + 4, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 着陆支架
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(lx - 10, ly + 8);
      ctx.lineTo(lx - 18, ly + 17);
      ctx.moveTo(lx + 10, ly + 8);
      ctx.lineTo(lx + 18, ly + 17);
      ctx.stroke();

      // 飞船主体舱（白+蓝+橙配色呼应呦呦航天服）
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(lx - 14, ly - 14, 28, 24, 8);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 蓝色舷窗
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.arc(lx, ly - 3, 6.5, 0, Math.PI * 2);
      ctx.fill();

      // 定期同步遥测 HUD（避免每帧 React 重渲染）
      hudTimer += dt;
      if (hudTimer > 0.08 && s.status === 'flying') {
        hudTimer = 0;
        const alt = Math.max(0, Math.round(((GROUND_Y - s.y) / (GROUND_Y - 0.12)) * 120));
        const vs = Math.max(0, Number((s.vy * 42).toFixed(1)));
        setHud((prev) => ({
          ...prev,
          altitude: alt,
          vSpeed: vs,
          fuel: Math.round(s.fuel),
        }));
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [showLesson]);

  if (showLesson) {
    return (
      <PreLessonBriefing
        badge="第 3 关前置微课堂 · 牛顿反作用力 & 1/6g 月球重力"
        title="亲手驾驶登月舱！在 1/6 轻重力下稳稳刹车"
        speaker="commander"
        audioId="ep1_s3_lesson"
        audioFile="ep1/ep1_s3_lesson.mp3"
        fallbackText="火箭向下喷气产生向上的反作用力；月球引力只有地球的六分之一，轻点反推让落地速度小于每秒四米即可完美软着陆。"
        visual={
          <div className="flex flex-wrap items-center justify-center gap-5 py-2 text-center">
            <div className="px-4 py-3 rounded-2xl bg-sky-500/15 border border-sky-400/40">
              <div className="text-2xl">🎈⬆️</div>
              <div className="text-xs font-bold text-sky-200 mt-1">向下喷气 → 向上托起</div>
              <div className="text-[11px] text-slate-400">牛顿第三定律（反作用力）</div>
            </div>
            <div className="px-4 py-3 rounded-2xl bg-amber-500/15 border border-amber-400/40">
              <div className="text-2xl">⚖️ 60 kg → 10 kg</div>
              <div className="text-xs font-bold text-amber-200 mt-1">月球重力 = 地球的 1/6</div>
              <div className="text-[11px] text-slate-400">轻轻点喷就能稳稳漂浮减速</div>
            </div>
          </div>
        }
        bulletPoints={[
          {
            icon: '🎮',
            title: '电脑 & iPad 双操作',
            text: '电脑按住【空格键】反推点火、【← / →】左右微调；iPad 直接按住屏幕上的大点火按钮和左右箭头！',
          },
          {
            icon: '🎯',
            title: '安全软着陆标准',
            text: '停进中间绿色靶心，并且触地时「下降速度」保持在 4.0 m/s 以下（绿色数字）就大功告成！',
          },
        ]}
        onStartAction={() => setShowLesson(false)}
      />
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-3">
      {/* 实时遥测仪表盘 */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="glass-panel rounded-2xl p-3 text-center border border-sky-400/35">
          <div className="text-[11px] text-slate-400">距月面高度</div>
          <div className="text-lg sm:text-2xl font-mono font-extrabold text-sky-300">
            {hud.altitude} m
          </div>
        </div>
        <div
          className={`glass-panel rounded-2xl p-3 text-center border ${
            hud.vSpeed > 4.0 ? 'border-rose-400/70 bg-rose-950/50' : 'border-emerald-400/50'
          }`}
        >
          <div className="text-[11px] text-slate-400">下降速度（安全 ≤ 4.0）</div>
          <div
            className={`text-lg sm:text-2xl font-mono font-extrabold ${
              hud.vSpeed > 4.0 ? 'text-rose-300' : 'text-emerald-300'
            }`}
          >
            {hud.vSpeed.toFixed(1)} m/s
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-3 text-center border border-amber-400/35">
          <div className="text-[11px] text-slate-400">反推燃料余量</div>
          <div className="text-lg sm:text-2xl font-mono font-extrabold text-amber-300">
            {hud.fuel}%
          </div>
        </div>
      </div>

      {/* 实景驾驶窗 Canvas */}
      <div className="glass-panel rounded-3xl overflow-hidden border border-sky-400/45 relative">
        <canvas ref={canvasRef} className="w-full h-[300px] sm:h-[360px] block" />

        <div className="absolute top-3 left-3 right-3 flex justify-between pointer-events-none">
          <span className="px-3 py-1 rounded-full bg-slate-950/75 border border-sky-400/40 text-[11px] text-sky-200 font-semibold">
            🌙 月球南极 · 1/6g 轻重力着陆区
          </span>
          <button
            type="button"
            onClick={resetLander}
            className="pointer-events-auto px-3 py-1 rounded-full bg-slate-950/80 hover:bg-slate-800 border border-slate-500/50 text-[11px] text-slate-200 flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>重飞</span>
          </button>
        </div>
      </div>

      {/* 底部驾驶操控台（iPad 超大手指按钮 + 电脑键盘同步） */}
      <div className="glass-panel rounded-3xl p-4 space-y-3 border border-sky-400/35">
        <div className="text-xs sm:text-sm text-center font-medium text-sky-100">{hud.feedback}</div>

        {hud.status === 'landed' ? (
          <button
            type="button"
            onClick={onComplete}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-xl shadow-emerald-500/30 cursor-pointer active:scale-[0.98]"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>打开登月舱门 · 观看《踏足静海》电影大片！</span>
          </button>
        ) : hud.status === 'bounced' ? (
          <button
            type="button"
            onClick={resetLander}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold text-base flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
          >
            <RotateCcw className="w-5 h-5" />
            <span>收起安全气囊，再来一次完美着陆！</span>
          </button>
        ) : (
          <div className="grid grid-cols-4 gap-2.5">
            <button
              type="button"
              onPointerDown={() => {
                controlsRef.current.left = true;
              }}
              onPointerUp={() => {
                controlsRef.current.left = false;
              }}
              onPointerLeave={() => {
                controlsRef.current.left = false;
              }}
              className="py-4 rounded-2xl bg-slate-800/90 active:bg-sky-500/40 border border-slate-600 text-white font-bold flex items-center justify-center gap-1 cursor-pointer select-none"
            >
              <ArrowLeft className="w-5 h-5" />
              <span className="hidden sm:inline">左移</span>
            </button>

            <button
              type="button"
              onPointerDown={() => {
                controlsRef.current.thrust = true;
              }}
              onPointerUp={() => {
                controlsRef.current.thrust = false;
              }}
              onPointerLeave={() => {
                controlsRef.current.thrust = false;
              }}
              className="col-span-2 py-4 rounded-2xl bg-gradient-to-r from-sky-500 to-amber-500 active:from-amber-400 active:to-orange-500 border border-white/40 text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg shadow-sky-500/25 cursor-pointer select-none"
            >
              <Flame className="w-5 h-5" />
              <span>按住反推点火（空格键）</span>
            </button>

            <button
              type="button"
              onPointerDown={() => {
                controlsRef.current.right = true;
              }}
              onPointerUp={() => {
                controlsRef.current.right = false;
              }}
              onPointerLeave={() => {
                controlsRef.current.right = false;
              }}
              className="py-4 rounded-2xl bg-slate-800/90 active:bg-sky-500/40 border border-slate-600 text-white font-bold flex items-center justify-center gap-1 cursor-pointer select-none"
            >
              <span className="hidden sm:inline">右移</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
