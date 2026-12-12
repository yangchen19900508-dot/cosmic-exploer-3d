import React, { useState } from 'react';
import {
  Sparkles,
  ChevronLeft,
  Orbit,
  Play,
  Pause,
  RotateCcw,
  ZoomIn,
  AlertOctagon,
  Tag,
  Eye,
  Flame,
  Layers,
} from 'lucide-react';
import { DeepSpaceBodyId, GalaxyState, GalaxySubView } from '../types/cosmos';

interface GalaxyControlPanelProps {
  galaxyState: GalaxyState;
  onUpdateGalaxy: (partial: Partial<GalaxyState>) => void;
  onStartCollision: () => void;
  onToggleRogueBlackHole: () => void;
  onResetGalaxy: () => void;
  onTriggerWarp: (targetSubView: GalaxySubView) => void;
  onSelectDeepBody: (id: DeepSpaceBodyId) => void;
  onTriggerSupernova: () => void;
}

const SCALE_LAYERS: {
  id: GalaxySubView;
  badge: string;
  label: string;
  scaleText: string;
}[] = [
  { id: 'nearby', badge: '🌟', label: '邻近恒星系', scaleText: '4 ~ 640 光年' },
  { id: 'interior', badge: '🕳️', label: '银河内部奇观', scaleText: '2.6 万光年' },
  { id: 'group', badge: '🌌', label: '本星系群碰撞', scaleText: '5,500 万光年' },
  { id: 'cosmic-web', badge: '🕸️', label: '可观测宇宙网', scaleText: '930 亿光年' },
];

export const GalaxyControlPanel: React.FC<GalaxyControlPanelProps> = ({
  galaxyState,
  onUpdateGalaxy,
  onStartCollision,
  onToggleRogueBlackHole,
  onResetGalaxy,
  onTriggerWarp,
  onSelectDeepBody,
  onTriggerSupernova,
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
          <span>深空尺度控制台</span>
        </button>
      </div>
    );
  }

  return (
    <aside className="fixed left-3 top-[var(--hud-top)] bottom-[84px] z-30 w-[290px] sm:w-[312px] pointer-events-none flex flex-col">
      <div className="pointer-events-auto glass-panel rounded-3xl flex flex-col max-h-full overflow-hidden border-purple-400/35">
        {/* 头部 */}
        <div className="px-4 py-3 border-b border-slate-700/50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-purple-400" />
            <h2 className="text-sm font-bold text-white">宏大宇宙尺度跃迁台</h2>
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
          {/* 四级宏大深空尺度一键曲速切换 */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-300">选择要跃迁的宇宙尺度：</div>
            <div className="grid grid-cols-2 gap-1.5">
              {SCALE_LAYERS.map((layer) => {
                const active = galaxyState.subView === layer.id;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => {
                      if (!active) onTriggerWarp(layer.id);
                    }}
                    className={`p-2 rounded-xl border text-left transition-all cursor-pointer active:scale-[0.98] ${
                      active
                        ? 'bg-gradient-to-br from-purple-500/40 to-sky-500/35 border-sky-300/80 text-white shadow-md'
                        : 'bg-slate-900/70 border-slate-700/70 text-slate-300 hover:border-purple-400/60 hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-bold flex items-center gap-1">
                      <span>{layer.badge}</span>
                      <span>{layer.label}</span>
                    </div>
                    <div className="text-[10px] text-sky-200/80 font-mono mt-0.5">{layer.scaleText}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ========= 视图 1：邻近恒星与系外宜居带 ========= */}
          {galaxyState.subView === 'nearby' && (
            <div className="space-y-2 pt-2 border-t border-slate-700/50">
              <div className="text-xs font-semibold text-emerald-200">一键巡航太阳系邻居：</div>
              {[
                { id: 'proxima_centauri' as DeepSpaceBodyId, label: '☀️ 比邻星三星系统（真实三体）' },
                { id: 'trappist1' as DeepSpaceBodyId, label: '🌍 TRAPPIST-1 七星宜居带' },
                { id: 'betelgeuse' as DeepSpaceBodyId, label: '🔥 参宿四红超巨星（760倍太阳）' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectDeepBody(item.id)}
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-800/75 hover:bg-emerald-500/25 border border-slate-600/60 hover:border-emerald-400/60 text-left text-xs font-semibold text-slate-100 transition-all cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
              <p className="text-[11px] text-slate-300 bg-slate-900/70 border border-slate-700/60 rounded-xl p-2.5 leading-relaxed">
                💡 飞近参宿四时，看看它脚边那颗几乎看不见的微小金点——那就是我们的太阳！
              </p>
            </div>
          )}

          {/* ========= 视图 2：银河内部奇观（黑洞 + 创生之柱红外透视 + 超新星 + 双星） ========= */}
          {galaxyState.subView === 'interior' && (
            <>
              {/* 王炸奇观实验开关：韦布红外线透视 + 超新星爆发 */}
              <div className="space-y-2 pt-2 border-t border-slate-700/50">
                <div className="text-xs font-semibold text-teal-200">🔭 韦布望远镜 &amp; 超新星实验</div>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateGalaxy({ infraredMode: !galaxyState.infraredMode });
                    onSelectDeepBody('pillars');
                  }}
                  className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                    galaxyState.infraredMode
                      ? 'bg-gradient-to-r from-rose-500/35 to-amber-500/35 border-amber-300 text-amber-100 shadow-md'
                      : 'bg-teal-500/20 hover:bg-teal-500/35 border-teal-400/60 text-teal-100'
                  }`}
                >
                  <Eye className="w-4 h-4" />
                  <span>
                    {galaxyState.infraredMode ? '切回可见光观测创生之柱' : '🔭 开启韦布红外线透视创生之柱'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onTriggerSupernova}
                  className="w-full py-2.5 px-3 rounded-xl text-xs font-bold border bg-gradient-to-r from-rose-500/30 to-orange-500/30 hover:from-rose-500/45 hover:to-orange-500/45 border-rose-400/75 text-rose-100 flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98]"
                >
                  <Flame className="w-4 h-4 text-amber-300" />
                  <span>💥 引爆蟹状星云超新星大爆发！</span>
                </button>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-700/50">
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
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-700/50">
                <div className="text-xs font-semibold text-slate-300">一键锁定星系内部奇观</div>
                {[
                  { id: 'sgr_a' as DeepSpaceBodyId, label: '🕳️ 人马座 A* 黑洞（引力透镜）' },
                  { id: 'pillars' as DeepSpaceBodyId, label: '✨ 创生之柱星云（恒星育婴室）' },
                  { id: 'pulsar' as DeepSpaceBodyId, label: '⚡ 脉冲星（高速宇宙灯塔）' },
                  { id: 'crab_nebula' as DeepSpaceBodyId, label: '💥 蟹状星云（超新星遗迹）' },
                  { id: 'vampire_binary' as DeepSpaceBodyId, label: '🧛 双星吸血鬼吸积桥' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectDeepBody(item.id)}
                    className="w-full py-2 px-3 rounded-xl bg-slate-800/75 hover:bg-sky-500/25 border border-slate-600/60 hover:border-sky-400/60 text-left text-xs font-semibold text-slate-100 transition-all cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </>
          )}

          {/* ========= 视图 3：本星系群大碰撞与流浪黑洞 ========= */}
          {galaxyState.subView === 'group' && (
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

                <button
                  type="button"
                  onClick={onStartCollision}
                  className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all ${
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

              <div className="space-y-2 pt-2 border-t border-slate-700/50">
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
              </div>
            </>
          )}

          {/* ========= 视图 4：可观测宇宙网 & 拉尼亚凯亚超星系团 ========= */}
          {galaxyState.subView === 'cosmic-web' && (
            <div className="space-y-2 pt-2 border-t border-slate-700/50">
              <div className="text-xs font-semibold text-sky-200">终极宇宙大尺度巡航：</div>
              {[
                { id: 'laniakea' as DeepSpaceBodyId, label: '🪶 拉尼亚凯亚超星系团（10万座星系）' },
                { id: 'cosmic_web' as DeepSpaceBodyId, label: '🕸️ 930 亿光年宇宙网 & 大爆炸余晖' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectDeepBody(item.id)}
                  className="w-full py-2.5 px-3 rounded-xl bg-slate-800/75 hover:bg-purple-500/30 border border-slate-600/60 hover:border-purple-400/60 text-left text-xs font-semibold text-slate-100 transition-all cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
              <div className="text-[11px] text-indigo-100 bg-indigo-500/15 border border-indigo-400/35 rounded-xl p-2.5 leading-relaxed">
                🌌 你现在正站在人类观测的极限边界！屏幕上每一个发光的小点都不是一颗星星，而是一整座像银河系一样拥有千亿颗恒星的超级星系！
              </div>
            </div>
          )}

          {/* 底部通用：标签切换与重置 */}
          <div className="pt-2 border-t border-slate-700/50 flex gap-2">
            <button
              type="button"
              onClick={() => onUpdateGalaxy({ showLabels: !galaxyState.showLabels })}
              className={`px-3 py-2 rounded-xl text-xs font-medium border flex items-center gap-1 cursor-pointer ${
                galaxyState.showLabels
                  ? 'bg-slate-700/70 border-sky-400/40 text-sky-200'
                  : 'bg-slate-900/60 border-slate-700 text-slate-400'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>标签</span>
            </button>
            {galaxyState.subView === 'group' && (
              <button
                type="button"
                onClick={onResetGalaxy}
                className="flex-1 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
              >
                <RotateCcw className="w-3.5 h-3.5 text-sky-300" />
                <span>重置星系群</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
};
