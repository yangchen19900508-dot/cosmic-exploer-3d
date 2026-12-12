import React from 'react';
import { Sparkles, Volume2, Hand, Rocket } from 'lucide-react';

interface StartOverlayProps {
  onStart: () => void;
}

export const StartOverlay: React.FC<StartOverlayProps> = ({ onStart }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-[#02050d]/85 backdrop-blur-xl">
      {/* 动态星环背景光效 */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] rounded-full bg-sky-500/10 blur-3xl animate-pulse-slow" />
        <div className="absolute top-1/3 left-1/3 w-[320px] h-[320px] rounded-full bg-amber-500/10 blur-3xl animate-float" />
        <div className="absolute bottom-1/4 right-1/4 w-[300px] h-[300px] rounded-full bg-indigo-500/15 blur-3xl" />
      </div>

      <div className="relative w-full max-w-lg glass-panel rounded-3xl p-7 sm:p-9 text-center border border-sky-400/35">
        {/* 顶部来奇领航头像徽章 */}
        <div className="mx-auto mb-5 w-24 h-24 rounded-2xl p-1 bg-gradient-to-br from-amber-400 via-sky-400 to-indigo-500 shadow-lg shadow-sky-500/30 animate-float">
          <img
            src="./assets/laiki_hero.jpg"
            alt="AI 领航小狗来奇"
            className="w-full h-full rounded-[14px] object-cover"
          />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-xs font-medium mb-3">
          <Sparkles className="w-3.5 h-3.5" />
          COSMIC EXPLORER 3D v2.0 · 宏大宇宙沙盒 &amp; 英语护星
        </div>

        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white mb-2">
          星际探索者 2.0
          <span className="block text-lg sm:text-xl font-semibold text-transparent bg-clip-text bg-gradient-to-r from-sky-300 via-cyan-200 to-amber-300 mt-1">
            来奇领航 · 5 级宏大 3D 宇宙沙盒
          </span>
        </h1>

        <p className="text-slate-300 text-sm sm:text-base leading-relaxed mt-3 mb-6">
          探秘火星立体火山沙尘暴、韦布红外透视创生之柱、直抵 930 亿光年宇宙网，
          <br className="hidden sm:inline" />
          还能启动轨道激光炮，边学英语单词边保卫地球与火星！
        </p>

        {/* 特性标签 */}
        <div className="grid grid-cols-3 gap-2.5 mb-7 text-xs text-slate-200">
          <div className="rounded-xl bg-slate-900/65 border border-slate-700/60 p-2.5 flex flex-col items-center gap-1.5">
            <Hand className="w-4 h-4 text-sky-400" />
            <span>火山风暴 · 红外透视</span>
          </div>
          <div className="rounded-xl bg-slate-900/65 border border-slate-700/60 p-2.5 flex flex-col items-center gap-1.5">
            <Rocket className="w-4 h-4 text-amber-400" />
            <span>5 级宇宙 · 930 亿光年</span>
          </div>
          <div className="rounded-xl bg-slate-900/65 border border-slate-700/60 p-2.5 flex flex-col items-center gap-1.5">
            <Volume2 className="w-4 h-4 text-emerald-400" />
            <span>英语快选 · 行星防御</span>
          </div>
        </div>

        {/* 主启动按钮（用于解锁 iOS Safari Web Audio 与中文语音合成） */}
        <button
          type="button"
          onClick={onStart}
          className="group relative w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-sky-500 via-blue-500 to-indigo-500 hover:from-sky-400 hover:via-blue-400 hover:to-indigo-400 active:scale-[0.98] text-white font-bold text-lg shadow-xl shadow-sky-500/30 transition-all cursor-pointer flex items-center justify-center gap-2.5"
        >
          <Rocket className="w-5 h-5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          <span>点击开启宇宙之旅</span>
        </button>

        <p className="text-[11px] text-slate-400 mt-4">
          点击后将自动激活 iPad 科幻音效与中文语音播报 · 支持添加到主屏幕离线畅玩
        </p>
      </div>
    </div>
  );
};
