import React from 'react';
import { Volume2, VolumeX, Compass, Sun, Sparkles, Trophy, Focus, Rocket } from 'lucide-react';
import { GameMode } from '../types/cosmos';

interface TopNavBarProps {
  mode: GameMode;
  onModeChange: (mode: GameMode) => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onResetCamera: () => void;
  hasSelection: boolean;
  completedMissionsCount: number;
  totalMissionsCount: number;
}

export const TopNavBar: React.FC<TopNavBarProps> = ({
  mode,
  onModeChange,
  isMuted,
  onToggleMute,
  onResetCamera,
  hasSelection,
  completedMissionsCount,
  totalMissionsCount,
}) => {
  return (
    <header
      className={`fixed top-0 left-0 right-0 z-30 flex items-center justify-between gap-2 pointer-events-none px-3 pb-2 transition-colors ${
        mode === 'expedition'
          ? 'bg-gradient-to-b from-[#030712] via-[#030712]/95 to-transparent'
          : ''
      }`}
      style={{
        paddingTop: 'calc(max(12px, env(safe-area-inset-top, 0px)) + 4px)',
        paddingLeft: 'max(12px, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(12px, env(safe-area-inset-right, 0px))',
      }}
    >
      {/* 左侧品牌标题 */}
      <div className="pointer-events-auto glass-panel rounded-2xl px-3.5 py-2 flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400/30 to-sky-500/30 border border-sky-400/40 flex items-center justify-center shrink-0">
          <Compass className="w-4.5 h-4.5 text-sky-300" />
        </div>
        <div className="hidden sm:block leading-tight">
          <div className="text-sm font-bold text-white tracking-wide">星际探索者 3D</div>
          <div className="text-[10px] text-sky-300/80 font-mono">COSMIC EXPLORER</div>
        </div>
      </div>

      {/* 中间三大模式无缝切换栏 */}
      <nav className="pointer-events-auto glass-panel rounded-2xl p-1 flex items-center gap-1">
        <button
          type="button"
          onClick={() => onModeChange('expedition')}
          className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            mode === 'expedition'
              ? 'bg-gradient-to-r from-amber-500/40 to-rose-500/40 text-white border border-amber-300/80 shadow-inner shadow-amber-400/25'
              : 'text-amber-200/90 hover:text-white hover:bg-amber-500/15 border border-amber-400/30'
          }`}
        >
          <Rocket className="w-4 h-4 text-amber-300 shrink-0" />
          <span className="hidden md:inline">登月远征·第1集</span>
          <span className="md:hidden">登月剧</span>
        </button>

        <button
          type="button"
          onClick={() => onModeChange('solar')}
          className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
            mode === 'solar'
              ? 'bg-sky-500/30 text-white border border-sky-400/60 shadow-inner shadow-sky-400/20'
              : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
          }`}
        >
          <Sun className="w-4 h-4 text-amber-400 shrink-0" />
          <span>太阳系沙盒</span>
        </button>

        <button
          type="button"
          onClick={() => onModeChange('galaxy')}
          className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
            mode === 'galaxy'
              ? 'bg-purple-500/35 text-white border border-purple-400/70 shadow-inner shadow-purple-400/20'
              : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
          }`}
        >
          <Sparkles className="w-4 h-4 text-purple-300 shrink-0" />
          <span className="hidden md:inline">本星系群与黑洞</span>
          <span className="md:hidden">星系黑洞</span>
        </button>

        <button
          type="button"
          onClick={() => onModeChange('mission')}
          className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
            mode === 'mission'
              ? 'bg-amber-500/35 text-white border border-amber-400/70 shadow-inner shadow-amber-400/20'
              : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
          }`}
        >
          <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
          <span className="hidden md:inline">宇航员闯关</span>
          <span className="md:hidden">闯关</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/25 text-amber-200 border border-amber-400/40 font-mono">
            {completedMissionsCount}/{totalMissionsCount}
          </span>
        </button>
      </nav>

      {/* 右侧操作按钮：全景视角重置 + 全局静音开关 */}
      <div className="pointer-events-auto flex items-center gap-2">
        {mode !== 'expedition' && (
          <button
            type="button"
            onClick={onResetCamera}
            className={`glass-panel rounded-2xl h-11 px-3 flex items-center gap-1.5 text-xs sm:text-sm font-medium transition-all cursor-pointer active:scale-95 ${
              hasSelection
                ? 'text-sky-200 border-sky-400/50 hover:bg-sky-500/20'
                : 'text-slate-200 hover:text-white hover:bg-white/10'
            }`}
            title="回到当前尺度全景视角"
          >
            <Focus className="w-4 h-4 text-sky-400" />
            <span className="hidden sm:inline">全景视角</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? '开启声音' : '全局静音'}
          className={`glass-panel rounded-2xl w-11 h-11 flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
            isMuted
              ? 'border-rose-400/50 text-rose-300 bg-rose-950/50'
              : 'border-sky-400/40 text-sky-300 hover:bg-sky-500/20'
          }`}
          title={isMuted ? '声音已关闭（点击开启）' : '声音已开启（点击静音）'}
        >
          {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </div>
    </header>
  );
};
