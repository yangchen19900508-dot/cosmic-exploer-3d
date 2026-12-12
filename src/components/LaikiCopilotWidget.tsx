import React, { useEffect, useState } from 'react';
import { Volume2, X, Sparkles } from 'lucide-react';
import { LaikiMessage } from '../types/cosmos';
import { speechEngine } from '../utils/speechEngine';
import { audioEngine } from '../utils/audioEngine';

interface LaikiCopilotWidgetProps {
  message: LaikiMessage | null;
  hasRightPanelOpen: boolean;
  onQuickTipClick: () => void;
}

/**
 * AI 太空小狗「来奇」领航助手：
 * - 停靠在屏幕右下角（高于底部快捷停靠栏），绝不遮挡 3D 核心区域
 * - 触发火星沙尘暴、韦布红外透视、超新星爆发、宇宙网跃迁或单词连击时弹出俏皮科普气泡
 * - 支持随时一键折叠成可爱头像，点击头像即刻获取一条新宇宙冷知识
 */
export const LaikiCopilotWidget: React.FC<LaikiCopilotWidgetProps> = ({
  message,
  hasRightPanelOpen,
  onQuickTipClick,
}) => {
  const [bubbleOpen, setBubbleOpen] = useState(false);

  useEffect(() => {
    if (message) {
      setBubbleOpen(true);
    }
  }, [message]);

  // 右侧百科卡片打开时在窄屏下微调位置或自动收起气泡避免重叠
  const rightOffsetClass = hasRightPanelOpen ? 'right-3 sm:right-[368px]' : 'right-3 sm:right-4';

  const moodAccent =
    message?.mood === 'excited'
      ? 'border-amber-400/80 shadow-amber-500/25'
      : message?.mood === 'wow'
        ? 'border-purple-400/80 shadow-purple-500/25'
        : message?.mood === 'cheer'
          ? 'border-emerald-400/80 shadow-emerald-500/25'
          : 'border-sky-400/75 shadow-sky-500/25';

  return (
    <div
      className={`fixed bottom-[76px] ${rightOffsetClass} z-30 flex items-end gap-2.5 pointer-events-none transition-all duration-300`}
    >
      {/* 来奇俏皮对话气泡 */}
      {bubbleOpen && message && (
        <div
          className={`pointer-events-auto glass-panel rounded-2xl p-3.5 max-w-[260px] sm:max-w-[300px] border-2 shadow-2xl ${moodAccent}`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="text-xs font-extrabold text-sky-300 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="truncate">🐶 来奇 · {message.title}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  audioEngine.playClick();
                  speechEngine.speak(`laiki_${message.id}`, message.text, undefined, false);
                }}
                className="w-6 h-6 rounded-lg bg-sky-500/25 hover:bg-sky-500/45 text-sky-200 flex items-center justify-center cursor-pointer"
                title="让来奇读出来"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setBubbleOpen(false)}
                className="w-6 h-6 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
                title="收起气泡"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-100 leading-relaxed">{message.text}</p>
        </div>
      )}

      {/* 来奇高清圆头像按钮 */}
      <button
        type="button"
        onClick={() => {
          audioEngine.playClick();
          if (bubbleOpen) {
            onQuickTipClick();
          } else {
            setBubbleOpen(true);
            if (!message) onQuickTipClick();
          }
        }}
        className="pointer-events-auto relative w-14 h-14 rounded-2xl p-0.5 bg-gradient-to-br from-sky-400 via-cyan-300 to-amber-400 shadow-xl shadow-sky-500/35 hover:scale-105 active:scale-95 transition-transform cursor-pointer shrink-0"
        title="点击召唤 AI 领航小狗来奇"
      >
        <img
          src="./assets/laiki_hero.jpg"
          alt="AI 太空小狗来奇"
          className="w-full h-full rounded-[14px] object-cover bg-slate-900"
        />
        <span className="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-full bg-sky-500 text-[9px] font-extrabold text-white shadow">
          来奇
        </span>
      </button>
    </div>
  );
};
