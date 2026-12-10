import React, { useEffect } from 'react';
import { Volume2, Play, Sparkles } from 'lucide-react';
import { speechEngine } from '../../utils/speechEngine';

interface PreLessonBriefingProps {
  badge: string;
  title: string;
  speaker: 'commander' | 'laiki';
  audioId: string;
  audioFile: string;
  fallbackText: string;
  bulletPoints: { icon: string; title: string; text: string }[];
  visual?: React.ReactNode;
  onStartAction: () => void;
}

/**
 * 15 秒前置知识微课堂面板：
 * 在每个物理/化学/数学动手关卡前，由指挥官或小狗来奇先用图解+语音讲透原理，再让呦呦动手！
 */
export const PreLessonBriefing: React.FC<PreLessonBriefingProps> = ({
  badge,
  title,
  speaker,
  audioId,
  audioFile,
  fallbackText,
  bulletPoints,
  visual,
  onStartAction,
}) => {
  useEffect(() => {
    speechEngine.speak(audioId, fallbackText, audioFile, true);
    return () => {
      speechEngine.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioId]);

  const avatar =
    speaker === 'laiki' ? './assets/expedition/laiki_hero.jpg' : './assets/expedition/youyou_hero.jpg';
  const speakerTitle = speaker === 'laiki' ? '🐶 AI 小狗来奇 · 任务小助教' : '🎙️ 地面总控指挥官 · 前置微课堂';

  return (
    <div className="w-full max-w-5xl mx-auto glass-panel rounded-3xl p-5 sm:p-7 border border-sky-400/45 shadow-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/60 pb-4">
        <div className="flex items-center gap-3">
          <img
            src={avatar}
            alt={speakerTitle}
            className="w-12 h-12 rounded-2xl object-cover border-2 border-sky-400/70 shadow-md"
          />
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300 bg-amber-500/15 border border-amber-400/35 px-2.5 py-0.5 rounded-full mb-1">
              <Sparkles className="w-3 h-3" />
              {badge}
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-white">{title}</h3>
          </div>
        </div>

        <button
          type="button"
          onClick={() => speechEngine.speak(audioId, fallbackText, audioFile, true)}
          className="px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer active:scale-95"
        >
          <Volume2 className="w-4 h-4" />
          <span>重听讲解</span>
        </button>
      </div>

      {/* 可视化科学原理图示 */}
      {visual && (
        <div className="rounded-2xl bg-slate-950/70 border border-slate-700/60 p-4 flex items-center justify-center">
          {visual}
        </div>
      )}

      {/* 核心前置原理要点卡片 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {bulletPoints.map((pt, i) => (
          <div
            key={i}
            className="rounded-2xl bg-slate-900/70 border border-slate-700/60 p-3.5 flex items-start gap-3"
          >
            <span className="text-2xl leading-none shrink-0">{pt.icon}</span>
            <div>
              <div className="text-xs sm:text-sm font-bold text-sky-200 mb-1">{pt.title}</div>
              <p className="text-xs text-slate-300 leading-relaxed">{pt.text}</p>
            </div>
          </div>
        ))}
      </div>

      {/* 开始动手按钮 */}
      <div className="flex justify-end pt-1">
        <button
          type="button"
          onClick={() => {
            speechEngine.stop();
            onStartAction();
          }}
          className="w-full sm:w-auto px-8 py-3.5 rounded-2xl bg-gradient-to-r from-sky-500 via-blue-500 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 text-white font-bold text-sm sm:text-base shadow-lg shadow-sky-500/30 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
        >
          <Play className="w-4.5 h-4.5 fill-current" />
          <span>听懂啦，开始动手挑战！</span>
        </button>
      </div>
    </div>
  );
};
