import React from 'react';
import { Ruler } from 'lucide-react';

export const RealScaleBanner: React.FC = () => {
  return (
    <div className="fixed top-[var(--hud-top)] left-1/2 -translate-x-1/2 z-20 pointer-events-none hidden md:flex">
      <div className="glass-panel rounded-2xl px-4 py-2 border-indigo-400/50 bg-indigo-950/60 flex items-center gap-2.5 max-w-xl">
        <Ruler className="w-4 h-4 text-indigo-300 shrink-0" />
        <p className="text-xs text-indigo-100 leading-snug">
          <strong className="text-amber-300">真实距离参考模式：</strong>
          真实宇宙空旷得惊人！若把太阳缩成一颗篮球，地球在 <strong>26 米</strong>外仅如绿豆，海王星远在 <strong>780 米</strong>外（1 AU ≈ 1.5 亿千米）。点击任意星球查看专属比例类比！
        </p>
      </div>
    </div>
  );
};
