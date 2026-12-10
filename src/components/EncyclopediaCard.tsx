import React from 'react';
import { X, Volume2, Square, Sparkles, Ruler, Crosshair, Rocket } from 'lucide-react';
import { EncyclopediaBodyData, ScaleMode } from '../types/cosmos';

interface EncyclopediaCardProps {
  body: EncyclopediaBodyData;
  scaleMode: ScaleMode;
  isSolarBody: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  onSpeak: () => void;
  onClose: () => void;
  onLaunchCometAtBody?: () => void;
  onWarpInside?: () => void;
}

export const EncyclopediaCard: React.FC<EncyclopediaCardProps> = ({
  body,
  scaleMode,
  isSolarBody,
  isSpeaking,
  isMuted,
  onSpeak,
  onClose,
  onLaunchCometAtBody,
  onWarpInside,
}) => {
  const labels = body.statLabels || {
    diameter: '直径大小',
    distanceFromSun: '距离太阳',
    temperature: '表面温度',
    orbitPeriod: '公转一年',
    dayLength: '自转一天',
    moons: '卫星家族',
  };

  return (
    <aside className="fixed right-3 top-[var(--hud-top)] bottom-[84px] z-30 w-[calc(100vw-24px)] max-w-[348px] pointer-events-none flex flex-col">
      <div className="pointer-events-auto glass-panel rounded-3xl flex flex-col max-h-full overflow-hidden border border-sky-400/35">
        {/* 顶部标题区 */}
        <div className="p-4 border-b border-slate-700/50 flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span
                className="w-3.5 h-3.5 rounded-full shrink-0 shadow-sm"
                style={{
                  backgroundColor: body.badgeColor,
                  boxShadow: `0 0 12px ${body.badgeColor}`,
                }}
              />
              <h3 className="text-lg font-bold text-white truncate">{body.name}</h3>
              <span className="text-xs font-mono text-slate-400 truncate">{body.englishName}</span>
            </div>
            <p className="text-[11px] text-sky-300 font-medium">{body.category}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            aria-label="关闭科普卡片"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 滚动正文内容 */}
        <div className="hud-scroll overflow-y-auto p-4 space-y-4">
          {/* 太空播报员真人讲解按钮 + 快捷互动按钮 */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onSpeak}
              disabled={isMuted}
              className={`flex-1 py-2.5 px-3.5 rounded-2xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] border ${
                isMuted
                  ? 'bg-slate-800/60 border-slate-700 text-slate-500 cursor-not-allowed'
                  : isSpeaking
                    ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200 shadow-lg shadow-emerald-500/15'
                    : 'bg-gradient-to-r from-sky-500/30 to-indigo-500/30 hover:from-sky-500/40 hover:to-indigo-500/40 border-sky-400/60 text-white'
              }`}
            >
              {isSpeaking ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>播报员讲解中…（点击停止）</span>
                  <span className="flex items-end gap-0.5 h-3.5 ml-1">
                    <span className="w-0.5 h-3 bg-emerald-300 voice-bar" style={{ animationDelay: '0ms' }} />
                    <span className="w-0.5 h-3.5 bg-emerald-300 voice-bar" style={{ animationDelay: '180ms' }} />
                    <span className="w-0.5 h-2.5 bg-emerald-300 voice-bar" style={{ animationDelay: '340ms' }} />
                  </span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 text-sky-300" />
                  <span>{isMuted ? '声音已静音（右上角可开启）' : '🎙️ 太空播报员实时讲解'}</span>
                </>
              )}
            </button>

            {isSolarBody && onLaunchCometAtBody && (
              <button
                type="button"
                onClick={onLaunchCometAtBody}
                className="px-3 py-2.5 rounded-2xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 flex items-center justify-center cursor-pointer active:scale-95 transition-all"
                title={`朝${body.name}发射一颗彗星！`}
              >
                <Crosshair className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* 若为星系，展示一键曲速跃迁进入星系内部按钮 */}
          {body.canWarpInside && onWarpInside && (
            <button
              type="button"
              onClick={onWarpInside}
              className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-indigo-500/40 via-purple-500/40 to-sky-500/40 hover:from-indigo-500/55 hover:to-sky-500/55 border border-purple-300/65 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-purple-500/20 cursor-pointer active:scale-[0.98]"
            >
              <Rocket className="w-4 h-4 text-sky-200" />
              <span>启动曲速跃迁 · 进入星系内部 360° 探险</span>
            </button>
          )}

          {/* 一句话亮点简介 */}
          <div className="rounded-2xl bg-slate-900/65 border border-slate-700/60 p-3">
            <div className="text-xs font-bold text-amber-300 mb-1">✨ {body.tagline}</div>
            <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed">{body.description}</p>
          </div>

          {/* 真实距离比例趣味参考提示 */}
          <div
            className={`rounded-2xl p-3 border transition-all ${
              scaleMode === 'real-reference'
                ? 'bg-indigo-500/25 border-indigo-400/70 shadow-md shadow-indigo-500/15'
                : 'bg-indigo-950/35 border-indigo-500/30'
            }`}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-300 mb-1">
              <Ruler className="w-3.5 h-3.5" />
              <span>宇宙尺度趣味类比</span>
            </div>
            <p className="text-xs text-indigo-100 leading-relaxed">{body.realScaleAnalogy}</p>
          </div>

          {/* 核心天文档案网格 */}
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: labels.diameter, value: body.stats.diameter },
              { label: labels.distanceFromSun, value: body.stats.distanceFromSun },
              { label: labels.temperature, value: body.stats.temperature },
              { label: labels.orbitPeriod, value: body.stats.orbitPeriod },
              { label: labels.dayLength, value: body.stats.dayLength },
              { label: labels.moons, value: body.stats.moons },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl bg-slate-900/55 border border-slate-700/50 p-2.5"
              >
                <div className="text-[10px] text-slate-400 mb-0.5">{item.label}</div>
                <div className="text-xs font-semibold text-slate-100 leading-snug">{item.value}</div>
              </div>
            ))}
          </div>

          {/* 趣味冷知识 */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>小小宇航员 · 趣味冷知识</span>
            </div>
            <ul className="space-y-2">
              {body.funFacts.map((fact, idx) => (
                <li
                  key={idx}
                  className="text-xs text-slate-200 leading-relaxed rounded-xl bg-sky-500/10 border border-sky-400/20 p-2.5 flex gap-2"
                >
                  <span className="w-5 h-5 rounded-full bg-sky-500/25 text-sky-300 text-[11px] font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </aside>
  );
};
