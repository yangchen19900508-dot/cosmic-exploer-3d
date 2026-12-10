import React, { useEffect, useState } from 'react';
import { Volume2, SkipForward, Film, RotateCcw } from 'lucide-react';
import { CutsceneConfig } from '../../data/episode1Data';
import { speechEngine } from '../../utils/speechEngine';

interface CutsceneTheaterProps {
  config: CutsceneConfig;
  onContinue: () => void;
}

/**
 * 电影级过场视频剧场：
 * - 自动优先播放 public/assets/videos/ep1_cgX_*.mp4（1080p AI 生成电影视频）
 * - 在视频渲染前自动播放 16:9 电影关键帧动态推拉镜头（Ken Burns 动效）+ 指挥官/来奇真实配音 + 电影字幕
 */
export const CutsceneTheater: React.FC<CutsceneTheaterProps> = ({ config, onContinue }) => {
  const [hasVideo, setHasVideo] = useState(false);
  const [imgFallback, setImgFallback] = useState(false);
  const [replayKey, setReplayKey] = useState(0);

  useEffect(() => {
    let active = true;
    fetch(config.videoFile, { method: 'HEAD' })
      .then((res) => {
        if (active && res.ok && res.headers.get('content-type')?.includes('video')) {
          setHasVideo(true);
        } else if (active) {
          setHasVideo(false);
        }
      })
      .catch(() => {
        if (active) setHasVideo(false);
      });

    speechEngine.speak(config.id, config.caption, config.narrationAudio, false);

    return () => {
      active = false;
      speechEngine.stop();
    };
  }, [config, replayKey]);

  const displayImage = imgFallback ? './assets/expedition/duo_bridge.jpg' : config.fallbackImage;

  return (
    <div className="w-full max-w-6xl mx-auto space-y-4">
      <div className="glass-panel rounded-3xl overflow-hidden border border-amber-400/50 shadow-2xl">
        {/* 顶部影院标题栏 */}
        <div className="px-5 py-3 bg-slate-950/85 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Film className="w-4.5 h-4.5 text-amber-400" />
            <span className="text-sm sm:text-base font-bold text-white">{config.title}</span>
          </div>
          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/40 font-mono">
            {hasVideo ? '1080P AI 电影过场' : '电影分镜演出版'}
          </span>
        </div>

        {/* 16:9 宽银幕放映区 */}
        <div className="relative aspect-video bg-black overflow-hidden">
          {hasVideo ? (
            <video
              key={replayKey}
              src={config.videoFile}
              poster={displayImage}
              autoPlay
              loop
              playsInline
              controls={false}
              className="w-full h-full object-cover"
            />
          ) : (
            <img
              key={replayKey}
              src={displayImage}
              alt={config.title}
              onError={() => setImgFallback(true)}
              className="w-full h-full object-cover animate-[kenburns_12s_ease-in-out_infinite_alternate]"
              style={{ transformOrigin: 'center center' }}
            />
          )}

          {/* 电影级底部渐变与中文台词字幕 */}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-4 sm:p-6">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-300 mb-1">
              <span>{config.speaker === '来奇' ? '🐶 来奇' : '🎙️ 地面总控指挥官'}</span>
            </div>
            <p className="text-sm sm:text-lg font-semibold text-white leading-relaxed drop-shadow">
              {config.caption}
            </p>
          </div>
        </div>

        {/* 底部剧场控制栏 */}
        <div className="px-5 py-3.5 bg-slate-950/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setReplayKey((k) => k + 1)}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重播本段</span>
            </button>
            <button
              type="button"
              onClick={() => speechEngine.speak(config.id, config.caption, config.narrationAudio, false)}
              className="px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>重听旁白</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              speechEngine.stop();
              onContinue();
            }}
            className="px-7 py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 via-blue-500 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 text-white font-bold text-sm flex items-center gap-2 shadow-lg shadow-sky-500/30 cursor-pointer active:scale-95"
          >
            <span>继续下一阶段任务</span>
            <SkipForward className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
