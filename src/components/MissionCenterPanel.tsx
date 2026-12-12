import React, { useState } from 'react';
import {
  Trophy,
  Star,
  HelpCircle,
  CheckCircle2,
  Compass,
  Award,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Rocket,
  RotateCcw,
  Flame,
  Orbit,
  Crown,
} from 'lucide-react';
import {
  AchievementBadge,
  AstronautProgress,
  MissionItem,
} from '../types/cosmos';
import { ACHIEVEMENT_BADGES, ASTRONAUT_MISSIONS } from '../data/missionsData';

interface MissionCenterPanelProps {
  progress: AstronautProgress;
  activeMissionIndex: number;
  currentSceneScope: MissionItem['scope'];
  lastRewardBanner: { title: string; fact: string } | null;
  onSelectMissionIndex: (idx: number) => void;
  onAnswerQuiz: (mission: MissionItem, optionIdx: number) => void;
  onJumpToMissionScope: (scope: MissionItem['scope']) => void;
  onResetProgress: () => void;
}

const BadgeIcon: React.FC<{ badge: AchievementBadge; unlocked: boolean }> = ({
  badge,
  unlocked,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const renderSvg = () => {
    const cls = 'w-6 h-6 text-white';
    switch (badge.iconKey) {
      case 'solar':
        return <Flame className={cls} />;
      case 'gravity':
        return <Orbit className={cls} />;
      case 'warp':
        return <Rocket className={cls} />;
      case 'blackhole':
        return <Sparkles className={cls} />;
      case 'collision':
        return <Compass className={cls} />;
      case 'commander':
        return <Crown className={cls} />;
    }
  };

  return (
    <div
      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border transition-all ${
        unlocked
          ? `bg-gradient-to-br ${badge.gradient} border-white/50 shadow-lg`
          : 'bg-slate-800/80 border-slate-700 grayscale opacity-45'
      }`}
    >
      {!imgFailed ? (
        <img
          src={`./assets/badges/${badge.externalBadgeFile}`}
          alt={badge.name}
          onError={() => setImgFailed(true)}
          className="w-10 h-10 object-contain"
        />
      ) : (
        renderSvg()
      )}
    </div>
  );
};

export const MissionCenterPanel: React.FC<MissionCenterPanelProps> = ({
  progress,
  activeMissionIndex,
  currentSceneScope,
  lastRewardBanner,
  onSelectMissionIndex,
  onAnswerQuiz,
  onJumpToMissionScope,
  onResetProgress,
}) => {
  const [tab, setTab] = useState<'challenge' | 'badges'>('challenge');
  const [showHint, setShowHint] = useState(false);
  const [wrongOptionIdx, setWrongOptionIdx] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const mission = ASTRONAUT_MISSIONS[activeMissionIndex] || ASTRONAUT_MISSIONS[0];
  const isCompleted = progress.completedMissionIds.includes(mission.id);
  const totalCompleted = progress.completedMissionIds.length;
  const totalStars = ASTRONAUT_MISSIONS.reduce(
    (sum, m) => (progress.completedMissionIds.includes(m.id) ? sum + m.stars : sum),
    0,
  );

  const scopeLabelMap: Record<MissionItem['scope'], string> = {
    solar: '☀️ 太阳系沙盒',
    'galaxy-nearby': '🌟 邻近恒星系',
    'galaxy-interior': '🕳️ 银河系内部第一视角',
    'galaxy-group': '🌌 本星系群',
    'galaxy-web': '🕸️ 930 亿光年宇宙网',
  };

  const needsSceneSwitch = currentSceneScope !== mission.scope;

  const handlePrev = () => {
    setShowHint(false);
    setWrongOptionIdx(null);
    onSelectMissionIndex((activeMissionIndex - 1 + ASTRONAUT_MISSIONS.length) % ASTRONAUT_MISSIONS.length);
  };

  const handleNext = () => {
    setShowHint(false);
    setWrongOptionIdx(null);
    onSelectMissionIndex((activeMissionIndex + 1) % ASTRONAUT_MISSIONS.length);
  };

  const handleOptionClick = (idx: number) => {
    if (isCompleted) return;
    if (idx !== mission.correctOptionIndex) {
      setWrongOptionIdx(idx);
      onAnswerQuiz(mission, idx);
    } else {
      setWrongOptionIdx(null);
      onAnswerQuiz(mission, idx);
    }
  };

  if (collapsed) {
    return (
      <div className="fixed left-3 top-[var(--hud-top)] z-30">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="glass-panel rounded-2xl px-3.5 py-2.5 flex items-center gap-2 text-sm font-bold text-amber-200 border-amber-400/50 cursor-pointer active:scale-95"
        >
          <Trophy className="w-4 h-4 text-amber-400" />
          <span>
            第 {mission.id}/15 关 · {mission.title}
          </span>
        </button>
      </div>
    );
  }

  return (
    <aside className="fixed left-3 top-[var(--hud-top)] bottom-[84px] z-30 w-[calc(100vw-24px)] max-w-[348px] pointer-events-none flex flex-col">
      <div className="pointer-events-auto glass-panel rounded-3xl flex flex-col max-h-full overflow-hidden border-amber-400/40">
        {/* 头部进度与 Tab 切换 */}
        <div className="p-3.5 border-b border-slate-700/50 shrink-0 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="w-4.5 h-4.5 text-amber-400" />
              <h2 className="text-sm font-bold text-white">小小宇航员闯关</h2>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-bold">
                {totalCompleted} / {ASTRONAUT_MISSIONS.length}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="flex items-center gap-1 text-xs font-bold text-yellow-300 px-2 py-0.5 rounded-full bg-yellow-500/15">
                <Star className="w-3.5 h-3.5 fill-yellow-300" />
                {totalStars}
              </span>
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                className="w-7 h-7 rounded-lg bg-slate-800/80 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                title="收起任务卡以全屏找星星"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setTab('challenge')}
              className={`py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 border ${
                tab === 'challenge'
                  ? 'bg-amber-500/25 border-amber-400/60 text-amber-100'
                  : 'bg-slate-800/60 border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>15 关挑战</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('badges')}
              className={`py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 border ${
                tab === 'badges'
                  ? 'bg-amber-500/25 border-amber-400/60 text-amber-100'
                  : 'bg-slate-800/60 border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>勋章馆 ({progress.unlockedBadgeIds.length}/{ACHIEVEMENT_BADGES.length})</span>
            </button>
          </div>
        </div>

        {/* 主内容滚动区 */}
        <div className="hud-scroll overflow-y-auto p-4 space-y-3.5">
          {tab === 'challenge' ? (
            <>
              {/* 关卡选择器条 */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handlePrev}
                  className="w-9 h-9 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer active:scale-95"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="text-center">
                  <div className="text-[11px] font-mono text-sky-300">
                    MISSION {String(mission.id).padStart(2, '0')} / 15
                  </div>
                  <div className="text-sm font-bold text-white flex items-center justify-center gap-1.5">
                    <span>{mission.title}</span>
                    {isCompleted && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleNext}
                  className="w-9 h-9 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer active:scale-95"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* 关卡迷你进度点 */}
              <div className="flex flex-wrap justify-center gap-1.5">
                {ASTRONAUT_MISSIONS.map((m, idx) => {
                  const done = progress.completedMissionIds.includes(m.id);
                  const current = idx === activeMissionIndex;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setShowHint(false);
                        setWrongOptionIdx(null);
                        onSelectMissionIndex(idx);
                      }}
                      className={`w-6 h-6 rounded-lg text-[10px] font-bold transition-all cursor-pointer border ${
                        current
                          ? 'bg-sky-500 border-white text-white scale-110'
                          : done
                            ? 'bg-emerald-500/30 border-emerald-400/60 text-emerald-200'
                            : 'bg-slate-800/70 border-slate-700 text-slate-400 hover:text-white'
                      }`}
                    >
                      {m.id}
                    </button>
                  );
                })}
              </div>

              {/* 任务类型与场景标签 */}
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span
                  className={`px-2.5 py-1 rounded-full font-semibold border ${
                    mission.kind === 'find'
                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                      : 'bg-purple-500/20 border-purple-400/50 text-purple-200'
                  }`}
                >
                  {mission.kind === 'find' ? '🔭 3D 宇宙寻星任务' : '🧠 趣味天文问答'}
                </span>
                <span className="text-slate-300">{scopeLabelMap[mission.scope]}</span>
              </div>

              {/* 任务题目正文 */}
              <div className="rounded-2xl bg-slate-900/70 border border-slate-700/70 p-3.5 space-y-2.5">
                <p className="text-xs sm:text-[13px] text-white font-medium leading-relaxed">
                  {mission.prompt}
                </p>

                {/* 若当前 3D 画面不在本关所属宇宙尺度，提供一键跳转/曲速按钮 */}
                {needsSceneSwitch && (
                  <button
                    type="button"
                    onClick={() => onJumpToMissionScope(mission.scope)}
                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-sky-500/35 to-indigo-500/35 hover:from-sky-500/50 hover:to-indigo-500/50 border border-sky-400/70 text-sky-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    <span>前往任务空域：{scopeLabelMap[mission.scope]}</span>
                  </button>
                )}

                {/* 3D 寻星任务行动提示 */}
                {mission.kind === 'find' && !isCompleted && !needsSceneSwitch && (
                  <div className="text-[11px] text-sky-200 bg-sky-500/15 border border-sky-400/35 rounded-xl px-3 py-2">
                    👆 请直接在右侧 3D 宇宙中旋转查找，并<strong>点击目标天体</strong>完成打卡！
                  </div>
                )}

                {/* 选择题选项按钮 */}
                {mission.kind === 'quiz' && mission.options && (
                  <div className="space-y-2 pt-1">
                    {mission.options.map((opt, idx) => {
                      const isCorrectOpt = idx === mission.correctOptionIndex;
                      const isWrongPicked = wrongOptionIdx === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleOptionClick(idx)}
                          disabled={isCompleted}
                          className={`w-full text-left py-2.5 px-3 rounded-xl text-xs font-medium border transition-all cursor-pointer active:scale-[0.98] ${
                            isCompleted && isCorrectOpt
                              ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100'
                              : isWrongPicked
                                ? 'bg-rose-500/25 border-rose-400/70 text-rose-100'
                                : 'bg-slate-800/80 hover:bg-sky-500/25 border-slate-600/70 hover:border-sky-400/60 text-slate-100'
                          }`}
                        >
                          <span className="inline-block w-5 font-mono font-bold text-sky-300">
                            {String.fromCharCode(65 + idx)}.
                          </span>
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 提示按钮与提示内容 */}
              {!isCompleted && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="text-xs text-amber-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>{showHint ? '收起小提示' : '需要宇宙导航员小提示吗？'}</span>
                  </button>
                  {showHint && (
                    <div className="mt-2 text-xs text-amber-100 bg-amber-500/15 border border-amber-400/35 rounded-xl p-2.5 leading-relaxed">
                      💡 {mission.hint}
                    </div>
                  )}
                </div>
              )}

              {/* 通关奖励彩蛋卡片 */}
              {(isCompleted || lastRewardBanner) && (
                <div className="rounded-2xl bg-gradient-to-br from-emerald-500/20 to-sky-500/20 border border-emerald-400/60 p-3.5 space-y-2">
                  <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{lastRewardBanner ? lastRewardBanner.title : '✨ 本关已通关！'}</span>
                  </div>
                  <p className="text-xs text-emerald-50 leading-relaxed">
                    {lastRewardBanner ? lastRewardBanner.fact : mission.rewardFact}
                  </p>
                  {activeMissionIndex < ASTRONAUT_MISSIONS.length - 1 && (
                    <button
                      type="button"
                      onClick={handleNext}
                      className="w-full py-2 rounded-xl bg-emerald-500/30 hover:bg-emerald-500/45 border border-emerald-300/60 text-white text-xs font-bold cursor-pointer active:scale-95"
                    >
                      挑战下一关（第 {mission.id + 1} 关）→
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            /* ========= 成就勋章馆 ========= */
            <div className="space-y-2.5">
              <div className="text-xs text-slate-300 leading-relaxed bg-slate-900/60 rounded-xl p-2.5 border border-slate-700/60">
                你的探索进度与成就勋章会自动保存在本设备中，断网重启也不会丢失！
              </div>

              {ACHIEVEMENT_BADGES.map((badge) => {
                const unlocked = progress.unlockedBadgeIds.includes(badge.id);
                return (
                  <div
                    key={badge.id}
                    className={`rounded-2xl p-3 border flex items-center gap-3 transition-all ${
                      unlocked
                        ? 'bg-slate-800/75 border-amber-400/50 shadow-md shadow-amber-500/10'
                        : 'bg-slate-900/55 border-slate-800'
                    }`}
                  >
                    <BadgeIcon badge={badge} unlocked={unlocked} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-xs font-bold ${unlocked ? 'text-white' : 'text-slate-400'}`}
                        >
                          {badge.name}
                        </span>
                        {unlocked && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-300 font-semibold">
                            已点亮
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                        {badge.description}
                      </p>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={onResetProgress}
                className="w-full py-2 rounded-xl bg-slate-900/80 hover:bg-rose-950/50 border border-slate-700 hover:border-rose-500/50 text-slate-400 hover:text-rose-200 text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>重置闯关与勋章记录</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
