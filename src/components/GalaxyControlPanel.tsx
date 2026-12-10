import React, { useState } from 'react';
import {
  Sparkles,
  ChevronLeft,
  Rocket,
  Orbit,
  Play,
  Pause,
  RotateCcw,
  ZoomIn,
  AlertOctagon,
  Tag,
  ArrowLeft,
} from 'lucide-react';
import { DeepSpaceBodyId, GalaxyState } from '../types/cosmos';

interface GalaxyControlPanelProps {
  galaxyState: GalaxyState;
  onUpdateGalaxy: (partial: Partial<GalaxyState>) => void;
  onStartCollision: () => void;
  onToggleRogueBlackHole: () => void;
  onResetGalaxy: () => void;
  onTriggerWarp: (targetSubView: 'group' | 'interior') => void;
  onSelectDeepBody: (id: DeepSpaceBodyId) => void;
}

export const GalaxyControlPanel: React.FC<GalaxyControlPanelProps> = ({
  galaxyState,
  onUpdateGalaxy,
  onStartCollision,
  onToggleRogueBlackHole,
  onResetGalaxy,
  onTriggerWarp,
  onSelectDeepBody,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });

  const yearsBillion = (galaxyState.collisionProgress * 6.5).toFixed(1);
  const collisionStageText =
    galaxyState.collisionProgress < 0.05
      ? '当前状态：银河系与仙女座相隔 254 万光年相望'
      : galaxyState.collisionProgress < 0.36
        ? '第一幕（约 40 亿年后）：万有引力加速互相飞奔！'
        : galaxyState.collisionProgress < 0.65
          ? '第二幕（约 45 亿年后）：初次穿透！甩出十万光年发光潮汐尾！'
          : galaxyState.collisionProgress < 0.92
            ? '第三幕（约 55 亿年后）：双星系核球螺旋共舞融合！'
            : '终幕（约 65 亿年后）：全新巨型椭圆星系“银仙星系”诞生！';

  const zoomFactor = (68 / galaxyState.telescopeFov).toFixed(1);

  if (collapsed) {
    return (
      <div className="fixed left-3 top-[var(--hud-top)] z-30 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="glass-panel rounded-2xl px-3.5 py-2.5 flex items-center gap-2 text-sm font-semibold text-purple-200 hover:text-white cursor-pointer active:scale-95"
        >
          <Sparkles className="w-4 h-4 text-purple-400" />
          <span>深空控制台</span>
        </button>
      </div>
    );
  }

  return (
    <aside className="fixed left-3 top-[var(--hud-top)] bottom-[84px] z-30 w-[286px] sm:w-[308px] pointer-events-none flex flex-col">
      <div className="pointer-events-auto glass-panel rounded-3xl flex flex-col max-h-full overflow-hidden border-purple-400/35">
        {/* 头部 */}
        <div className="px-4 py-3 border-b border-slate-700/50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-400" />
            <h2 className="text-sm font-bold text-white">
              {galaxyState.subView === 'group' ? '本星系群控制台' : '星系内部第一视角'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="w-8 h-8 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="hud-scroll overflow-y-auto p-4 space-y-4">
          {/* 视角跃迁切换卡片 */}
          {galaxyState.subView === 'group' ? (
            <button
              type="button"
              onClick={() => onTriggerWarp('interior')}
              className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-sky-500/35 via-indigo-500/40 to-purple-500/35 hover:from-sky-500/50 hover:to-purple-500/50 border border-sky-400/70 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 cursor-pointer active:scale-[0.98] transition-all"
            >
              <Rocket className="w-4 h-4 text-sky-300" />
              <span>曲速跃迁 · 进入银河系内部</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onTriggerWarp('group')}
              className="w-full py-2.5 px-4 rounded-2xl bg-slate-800/80 hover:bg-indigo-500/30 border border-indigo-400/50 text-indigo-100 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all"
            >
              <ArrowLeft className="w-4 h-4 text-indigo-300" />
              <span>曲速返回本星系群全景</span>
            </button>
          )}

          {/* ========= 模式 A：本星系群大事件模拟器 ========= */}
          {galaxyState.subView === 'group' ? (
            <>
              <div className="space-y-2.5 pt-2 border-t border-slate-700/50">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-purple-200 flex items-center gap-1.5">
                    <Orbit className="w-3.5 h-3.5 text-purple-400" />
                    45 亿年银河-仙女座大碰撞
                  </span>
                  <span className="text-[11px] font-mono font-bold text-amber-300">
                    +{yearsBillion} 亿年
                  </span>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onStartCollision}
                    className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all ${
                      galaxyState.collisionActive && !galaxyState.collisionPaused
                        ? 'bg-amber-500/25 border-amber-400/70 text-amber-100'
                        : 'bg-purple-500/30 hover:bg-purple-500/40 border-purple-400/70 text-white'
                    }`}
                  >
                    {galaxyState.collisionActive && !galaxyState.collisionPaused ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>暂停大碰撞</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>
                          {galaxyState.collisionProgress > 0.02 ? '继续演示碰撞' : '一键演示大碰撞'}
                        </span>
                      </>
                    )}
                  </button>
                </div>

                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={galaxyState.collisionProgress}
                  onChange={(e) =>
                    onUpdateGalaxy({
                      collisionActive: true,
                      collisionPaused: true,
                      collisionProgress: parseFloat(e.target.value),
                    })
                  }
                  className="cosmic-slider"
                />

                <div className="text-[11px] text-purple-100 bg-purple-500/15 border border-purple-400/35 rounded-xl p-2.5 leading-snug">
                  {collisionStageText}
                </div>
              </div>

              {/* 流浪黑洞物理互动 */}
              <div className="space-y-2 pt-3 border-t border-slate-700/50">
                <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <AlertOctagon className="w-3.5 h-3.5 text-rose-400" />
                  引力灾难实验室
                </span>

                <button
                  type="button"
                  onClick={onToggleRogueBlackHole}
                  className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] ${
                    galaxyState.rogueBlackHoleActive
                      ? 'bg-rose-500/30 border-rose-400 text-rose-100 shadow-lg shadow-rose-500/20'
                      : 'bg-slate-800/80 border-slate-600/70 text-slate-200 hover:border-purple-400/60'
                  }`}
                >
                  <span>🕳️</span>
                  <span>
                    {galaxyState.rogueBlackHoleActive ? '召回流浪黑洞' : '投放流浪黑洞扭曲旋臂'}
                  </span>
                </button>
                {galaxyState.rogueBlackHoleActive && (
                  <p className="text-[11px] text-rose-200/90 leading-snug">
                    一颗流浪黑洞正在强行穿过银河与仙女座旋臂，用超大引力把星流扯出漩涡！
                  </p>
                )}
              </div>

              {/* 重置星系群 */}
              <div className="pt-2 border-t border-slate-700/50 flex gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateGalaxy({ showLabels: !galaxyState.showLabels })}
                  className={`px-3 py-2.5 rounded-xl text-xs font-medium border flex items-center gap-1 cursor-pointer ${
                    galaxyState.showLabels
                      ? 'bg-slate-700/70 border-sky-400/40 text-sky-200'
                      : 'bg-slate-900/60 border-slate-700 text-slate-400'
                  }`}
                >
                  <Tag className="w-3.5 h-3.5" />
                  <span>标签</span>
                </button>
                <button
                  type="button"
                  onClick={onResetGalaxy}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-sky-300" />
                  <span>重置本星系群</span>
                </button>
              </div>
            </>
          ) : (
            /* ========= 模式 B：星系内部第一视角望远镜控制 ========= */
            <>
              <div className="space-y-2.5 pt-2 border-t border-slate-700/50">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-sky-200 flex items-center gap-1.5">
                    <ZoomIn className="w-3.5 h-3.5 text-sky-400" />
                    深空望远镜变焦
                  </span>
                  <span className="text-xs font-mono font-bold text-sky-300">{zoomFactor}x</span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={68}
                  step={1}
                  value={86 - galaxyState.telescopeFov}
                  onChange={(e) =>
                    onUpdateGalaxy({ telescopeFov: 86 - parseFloat(e.target.value) })
                  }
                  className="cosmic-slider"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                  <span>1.0x 360°广角</span>
                  <span>2.0x 聚焦</span>
                  <span>3.8x 极近长焦</span>
                </div>
              </div>

              {/* 快捷深空奇观巡航 */}
              <div className="space-y-2 pt-3 border-t border-slate-700/50">
                <div className="text-xs font-semibold text-slate-300">一键锁定星系内部奇观</div>
                {[
                  { id: 'sgr_a' as DeepSpaceBodyId, label: '🕳️ 人马座 A* 黑洞（引力透镜）' },
                  { id: 'pillars' as DeepSpaceBodyId, label: '✨ 创生之柱星云（恒星摇篮）' },
                  { id: 'pulsar' as DeepSpaceBodyId, label: '⚡ 脉冲星（高速宇宙灯塔）' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectDeepBody(item.id)}
                    className="w-full py-2.5 px-3 rounded-xl bg-slate-800/75 hover:bg-sky-500/25 border border-slate-600/60 hover:border-sky-400/60 text-left text-xs font-semibold text-slate-100 transition-all cursor-pointer active:scale-[0.98]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onUpdateGalaxy({ showLabels: !galaxyState.showLabels })}
                className={`w-full py-2 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 cursor-pointer ${
                  galaxyState.showLabels
                    ? 'bg-slate-700/70 border-sky-400/40 text-sky-200'
                    : 'bg-slate-900/60 border-slate-700 text-slate-400'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>{galaxyState.showLabels ? '隐藏星体名称标签' : '显示星体名称标签'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
};
