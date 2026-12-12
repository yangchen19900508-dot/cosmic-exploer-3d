import React from 'react';
import { SceneScope } from './canvas/CameraController';

interface CosmicScaleRulerProps {
  sceneScope: SceneScope;
  hidden: boolean;
  onJumpScope: (scope: SceneScope) => void;
}

const RULER_STEPS: {
  scope: SceneScope;
  icon: string;
  label: string;
  size: string;
}[] = [
  { scope: 'solar', icon: '☀️', label: '太阳系', size: '10⁹ km' },
  { scope: 'galaxy-nearby', icon: '🌟', label: '邻近恒星', size: '40 光年' },
  { scope: 'galaxy-interior', icon: '🕳️', label: '银河核心', size: '2.6万光年' },
  { scope: 'galaxy-group', icon: '🌌', label: '本星系群', size: '5千万光年' },
  { scope: 'galaxy-web', icon: '🕸️', label: '宇宙网', size: '930亿光年' },
];

/**
 * 右侧垂直 5 级宏大宇宙尺度标尺（10⁹ km → 930 亿光年）
 * 随时直觉感知当前所在尺度，并支持点击任意一级一键曲速跃迁！
 */
export const CosmicScaleRuler: React.FC<CosmicScaleRulerProps> = ({
  sceneScope,
  hidden,
  onJumpScope,
}) => {
  if (hidden) return null;

  return (
    <aside className="fixed right-3 top-1/2 -translate-y-1/2 z-20 hidden md:flex flex-col glass-panel rounded-2xl p-1.5 gap-1 border-sky-400/35">
      <div className="text-[9px] font-mono font-bold text-center text-sky-300/90 px-1 py-0.5 tracking-wider">
        宇宙尺度
      </div>
      {RULER_STEPS.map((step) => {
        const active = step.scope === sceneScope;
        return (
          <button
            key={step.scope}
            type="button"
            onClick={() => {
              if (!active) onJumpScope(step.scope);
            }}
            className={`px-2 py-1.5 rounded-xl text-left transition-all cursor-pointer border ${
              active
                ? 'bg-gradient-to-r from-sky-500/40 to-purple-500/40 border-sky-300/80 text-white shadow-md scale-[1.03]'
                : 'bg-slate-900/50 border-transparent text-slate-300 hover:bg-slate-800/80 hover:text-white'
            }`}
            title={`曲速跃迁至：${step.label}（${step.size}）`}
          >
            <div className="text-[11px] font-bold flex items-center gap-1 whitespace-nowrap">
              <span>{step.icon}</span>
              <span>{step.label}</span>
            </div>
            <div className="text-[9px] font-mono text-sky-200/80 pl-4">{step.size}</div>
          </button>
        );
      })}
    </aside>
  );
};
