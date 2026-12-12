import React, { useState } from 'react';
import {
  Sliders,
  ChevronLeft,
  Play,
  Pause,
  RotateCcw,
  Flame,
  Crosshair,
  Ruler,
  Eye,
  Tag,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { PhysicsState } from '../types/cosmos';
import { getDeviceQualityProfile } from '../utils/device';

interface PhysicsControlPanelProps {
  physics: PhysicsState;
  swallowedCount: number;
  onUpdatePhysics: (partial: Partial<PhysicsState>) => void;
  onResetSolarSystem: () => void;
  onQuickLaunchComet: () => void;
}

export const PhysicsControlPanel: React.FC<PhysicsControlPanelProps> = ({
  physics,
  swallowedCount,
  onUpdatePhysics,
  onResetSolarSystem,
  onQuickLaunchComet,
}) => {
  // 在较窄触屏设备上默认保留折叠能力，iPad 横屏默认展开方便直接玩，一键即可折叠释放全屏视野
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });

  const isTouch = getDeviceQualityProfile().isTouchDevice;

  const gravityStatus =
    physics.solarMassMultiplier < 0.55
      ? {
          color: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/40',
          text: '引力极弱：行星将挣脱轨道逃向深空！',
        }
      : physics.solarMassMultiplier < 0.88
        ? {
            color: 'text-sky-300 bg-sky-500/15 border-sky-400/30',
            text: '引力偏弱：行星轨道正被拉长成大椭圆',
          }
        : physics.solarMassMultiplier > 2.1
          ? {
              color: 'text-rose-300 bg-rose-500/20 border-rose-400/50',
              text: '引力超强：内侧行星面临被太阳吞噬危机！',
            }
          : physics.solarMassMultiplier > 1.25
            ? {
                color: 'text-amber-300 bg-amber-500/15 border-amber-400/40',
                text: '引力增强：行星加速向太阳俯冲变扁',
              }
            : {
                color: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30',
                text: '标准太阳质量：八大行星稳定运转',
              };

  if (collapsed) {
    return (
      <div className="fixed left-3 top-[var(--hud-top)] z-30 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="glass-panel rounded-2xl px-3.5 py-2.5 flex items-center gap-2 text-sm font-semibold text-sky-200 hover:text-white hover:border-sky-400/60 active:scale-95 transition-all cursor-pointer"
        >
          <Sliders className="w-4 h-4 text-sky-400" />
          <span>物理控制台</span>
          {swallowedCount > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-rose-500 text-white font-bold">
              -{swallowedCount}
            </span>
          )}
        </button>

        {physics.slingshotMode && (
          <button
            type="button"
            onClick={() => onUpdatePhysics({ slingshotMode: false })}
            className="glass-panel rounded-2xl px-3.5 py-2 flex items-center gap-1.5 text-xs font-semibold text-amber-200 border-amber-400/60 bg-amber-500/20 cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>退出弹弓模式</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <aside className="fixed left-3 top-[var(--hud-top)] bottom-[84px] z-30 w-[282px] sm:w-[304px] pointer-events-none flex flex-col">
      <div className="pointer-events-auto glass-panel rounded-3xl flex flex-col max-h-full overflow-hidden">
        {/* 面板头部 + 折叠按钮 */}
        <div className="px-4 py-3 border-b border-slate-700/50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-bold text-white">物理实验室控制台</h2>
          </div>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="w-8 h-8 rounded-xl bg-slate-800/70 hover:bg-slate-700/80 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            title="折叠控制台以获得更大视野"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* 可滚动控制区 */}
        <div className="hud-scroll overflow-y-auto p-4 space-y-4">
          {/* 1. 时间流速控制 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">时间流速</span>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-sky-300">
                  {physics.isPaused ? '已暂停' : `${physics.timeScale.toFixed(1)}x`}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdatePhysics({ isPaused: !physics.isPaused })}
                  className={`w-8 h-8 rounded-xl flex items-center justify-center border transition-all cursor-pointer active:scale-95 ${
                    physics.isPaused
                      ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-300'
                      : 'bg-slate-800/80 border-slate-600/60 text-slate-200 hover:border-sky-400/50'
                  }`}
                  title={physics.isPaused ? '继续运行' : '暂停时间'}
                >
                  {physics.isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0.1}
              max={5.0}
              step={0.1}
              value={physics.timeScale}
              onChange={(e) =>
                onUpdatePhysics({ timeScale: parseFloat(e.target.value), isPaused: false })
              }
              className="cosmic-slider"
            />
            <div className="flex justify-between text-[10px] text-slate-400 font-mono">
              <span>0.1x 慢放</span>
              <span>1.0x 标准</span>
              <span>5.0x 极速</span>
            </div>
          </div>

          {/* 2. 太阳质量 / 引力倍数实验 */}
          <div className="space-y-2 pt-3 border-t border-slate-700/50">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                太阳质量 / 引力倍数
              </span>
              <span className="text-xs font-mono font-bold text-amber-300">
                {physics.solarMassMultiplier.toFixed(2)}x M☉
              </span>
            </div>

            <input
              type="range"
              min={0.1}
              max={4.0}
              step={0.05}
              value={physics.solarMassMultiplier}
              onChange={(e) =>
                onUpdatePhysics({ solarMassMultiplier: parseFloat(e.target.value) })
              }
              className="cosmic-slider amber"
            />

            {/* 快捷物理实验预设 */}
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: '0.3x 飞散', val: 0.3 },
                { label: '1.0x 标准', val: 1.0 },
                { label: '2.8x 吞噬', val: 2.8 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onUpdatePhysics({ solarMassMultiplier: preset.val })}
                  className={`py-1.5 rounded-lg text-[11px] font-medium border transition-all cursor-pointer active:scale-95 ${
                    Math.abs(physics.solarMassMultiplier - preset.val) < 0.06
                      ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                      : 'bg-slate-800/60 border-slate-700/70 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className={`text-[11px] px-2.5 py-2 rounded-xl border flex items-start gap-1.5 leading-snug ${gravityStatus.color}`}>
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{gravityStatus.text}</span>
            </div>
          </div>

          {/* 3. 弹弓发射彗星 / 小行星撞击实验 */}
          <div className="space-y-2.5 pt-3 border-t border-slate-700/50">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5 text-sky-400" />
                彗星弹弓实验
              </span>
              {physics.slingshotMode && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/25 text-amber-300 border border-amber-400/40 animate-pulse">
                  瞄准中
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onUpdatePhysics({ slingshotMode: !physics.slingshotMode })}
              className={`w-full py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] ${
                physics.slingshotMode
                  ? 'bg-gradient-to-r from-amber-500/35 to-orange-500/35 border-amber-400 text-amber-100 shadow-lg shadow-amber-500/20'
                  : 'bg-slate-800/80 border-slate-600/70 text-slate-200 hover:border-sky-400/60'
              }`}
            >
              <Crosshair className="w-4 h-4" />
              <span>{physics.slingshotMode ? '退出拖拽弹弓模式' : '开启星空拖拽弹弓'}</span>
            </button>

            {physics.slingshotMode && (
              <p className="text-[11px] text-amber-200/90 bg-amber-500/10 border border-amber-400/30 rounded-xl px-2.5 py-2 leading-relaxed">
                {isTouch
                  ? '👆 用单指在空白星空按住并向后拉，松手即可沿蓝色弧线发射彗星！'
                  : '🖱️ 在空白星空按住鼠标左键向后拖拽，松开即可沿预测弧线发射彗星！'}
              </p>
            )}

            <button
              type="button"
              onClick={onQuickLaunchComet}
              className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-sky-200 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
            >
              <Sparkles className="w-4 h-4 text-sky-300" />
              <span>一键发射定向彗星</span>
            </button>
          </div>

          {/* 3.5 行星实景自然奇观实验室（火星沙尘暴 / 金星剥云 / 太阳风暴极光 / 立体地标） */}
          <div className="space-y-2 pt-3 border-t border-slate-700/50">
            <span className="text-xs font-semibold text-amber-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              行星天气与地貌实验
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onUpdatePhysics({ marsDustStorm: !physics.marsDustStorm })}
                className={`py-2 px-2 rounded-xl text-[11px] font-semibold border transition-all cursor-pointer active:scale-95 ${
                  physics.marsDustStorm
                    ? 'bg-orange-500/30 border-orange-400 text-orange-100 shadow-sm'
                    : 'bg-slate-800/65 border-slate-700/70 text-slate-300 hover:border-orange-400/50'
                }`}
              >
                🌪️ 火星沙尘暴
              </button>
              <button
                type="button"
                onClick={() => onUpdatePhysics({ venusRadarView: !physics.venusRadarView })}
                className={`py-2 px-2 rounded-xl text-[11px] font-semibold border transition-all cursor-pointer active:scale-95 ${
                  physics.venusRadarView
                    ? 'bg-rose-500/30 border-rose-400 text-rose-100 shadow-sm'
                    : 'bg-slate-800/65 border-slate-700/70 text-slate-300 hover:border-rose-400/50'
                }`}
              >
                🌋 金星雷达剥云
              </button>
              <button
                type="button"
                onClick={() => onUpdatePhysics({ solarFlareActive: !physics.solarFlareActive })}
                className={`py-2 px-2 rounded-xl text-[11px] font-semibold border transition-all cursor-pointer active:scale-95 ${
                  physics.solarFlareActive
                    ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100 shadow-sm'
                    : 'bg-slate-800/65 border-slate-700/70 text-slate-300 hover:border-emerald-400/50'
                }`}
              >
                🌌 太阳风暴极光
              </button>
              <button
                type="button"
                onClick={() => onUpdatePhysics({ showLandmarks: !physics.showLandmarks })}
                className={`py-2 px-2 rounded-xl text-[11px] font-semibold border transition-all cursor-pointer active:scale-95 ${
                  physics.showLandmarks
                    ? 'bg-sky-500/25 border-sky-400/70 text-sky-100'
                    : 'bg-slate-900/60 border-slate-700/60 text-slate-400'
                }`}
              >
                📍 星球真实地标
              </button>
            </div>
          </div>

          {/* 4. 比例模式与显示选项 */}
          <div className="space-y-2 pt-3 border-t border-slate-700/50">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Ruler className="w-3.5 h-3.5 text-indigo-400" />
              观测比例与辅助显示
            </span>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onUpdatePhysics({ scaleMode: 'educational' })}
                className={`py-2 px-2 rounded-xl text-[11px] font-medium border transition-all cursor-pointer ${
                  physics.scaleMode === 'educational'
                    ? 'bg-sky-500/25 border-sky-400/60 text-white'
                    : 'bg-slate-800/60 border-slate-700/70 text-slate-300'
                }`}
              >
                教学观赏比例
              </button>
              <button
                type="button"
                onClick={() => onUpdatePhysics({ scaleMode: 'real-reference' })}
                className={`py-2 px-2 rounded-xl text-[11px] font-medium border transition-all cursor-pointer ${
                  physics.scaleMode === 'real-reference'
                    ? 'bg-indigo-500/30 border-indigo-400/60 text-white'
                    : 'bg-slate-800/60 border-slate-700/70 text-slate-300'
                }`}
              >
                真实距离参考
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onUpdatePhysics({ showOrbits: !physics.showOrbits })}
                className={`py-2 px-2 rounded-xl text-[11px] font-medium border flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  physics.showOrbits
                    ? 'bg-slate-700/70 border-sky-400/40 text-sky-200'
                    : 'bg-slate-900/60 border-slate-700/60 text-slate-400'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>轨道轨迹</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdatePhysics({ showLabels: !physics.showLabels })}
                className={`py-2 px-2 rounded-xl text-[11px] font-medium border flex items-center justify-center gap-1 transition-all cursor-pointer ${
                  physics.showLabels
                    ? 'bg-slate-700/70 border-sky-400/40 text-sky-200'
                    : 'bg-slate-900/60 border-slate-700/60 text-slate-400'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>星球名牌</span>
              </button>
            </div>
          </div>

          {/* 5. 一键重置太阳系 */}
          <div className="pt-2">
            <button
              type="button"
              onClick={onResetSolarSystem}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-slate-800 to-slate-700 hover:from-sky-600/40 hover:to-indigo-600/40 border border-slate-500/50 hover:border-sky-400/60 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98]"
            >
              <RotateCcw className="w-4 h-4 text-sky-300" />
              <span>一键重置太阳系</span>
              {swallowedCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500/90 text-[10px] text-white">
                  已吞噬 {swallowedCount} 颗
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
