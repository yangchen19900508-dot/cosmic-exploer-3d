import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Shield,
  Volume2,
  Zap,
  BookOpen,
  Play,
  RotateCcw,
  Trophy,
  Sparkles,
  Flame,
  CheckCircle2,
  XCircle,
  Crosshair,
} from 'lucide-react';
import {
  DefensePlanet,
  DefenseQuizMode,
  DefenseSpeed,
  VocabCategory,
  VocabWord,
} from '../types/cosmos';
import { vocabStore, VocabStateSnapshot } from '../utils/vocabStore';
import { speechEngine } from '../utils/speechEngine';
import { audioEngine } from '../utils/audioEngine';
import { DefenseBattleSignal } from './canvas/DefenseBattleScene3D';

interface PlanetaryDefenseModeProps {
  highScore: number;
  battleSignalRef: React.MutableRefObject<DefenseBattleSignal>;
  onFinishRound: (score: number, defeatedCount: number) => void;
  onCelebrationBurst: () => void;
  onLaikiSpeak: (mood: 'excited' | 'wow' | 'tip' | 'cheer', title: string, text: string) => void;
  onOpenVocabManager: () => void;
}

interface ActiveQuestion {
  target: VocabWord;
  options: { id: string; label: string; isCorrect: boolean }[];
  phonicsMasked?: string;
  isRevenge: boolean;
}

const SPEED_SECONDS: Record<DefenseSpeed, number> = {
  slow: 14,
  normal: 10,
  fast: 7,
};

const TOTAL_WAVES = 10;
const MAX_SHIELD = 5;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** 为自然拼读模式挖空一个核心元音或辅音字母，生成 4 个单字母选项 */
function buildPhonicsChallenge(target: VocabWord): {
  masked: string;
  options: { id: string; label: string; isCorrect: boolean }[];
} {
  const raw = target.word;
  const letterIndices: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (/[a-zA-Z]/.test(raw[i])) letterIndices.push(i);
  }
  const vowelIndices = letterIndices.filter(
    (idx) => idx > 0 && idx < raw.length - 1 && /[aeiou]/i.test(raw[idx]),
  );
  const pickPool = vowelIndices.length > 0 ? vowelIndices : letterIndices.slice(1);
  const holeIdx =
    pickPool.length > 0 ? pickPool[Math.floor(Math.random() * pickPool.length)] : 0;

  const missingChar = raw[holeIdx].toLowerCase();
  const masked = raw.slice(0, holeIdx) + ' _ ' + raw.slice(holeIdx + 1);

  const vowels = ['a', 'e', 'i', 'o', 'u'];
  const consonants = ['b', 'c', 'd', 'f', 'g', 'h', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'w'];
  const distractorPool = /[aeiou]/.test(missingChar) ? vowels : consonants;
  const distractors = shuffle(distractorPool.filter((c) => c !== missingChar)).slice(0, 3);

  const options = shuffle([
    { id: `ch_${missingChar}`, label: missingChar.toUpperCase(), isCorrect: true },
    ...distractors.map((ch) => ({
      id: `ch_${ch}`,
      label: ch.toUpperCase(),
      isCorrect: false,
    })),
  ]);

  return { masked, options };
}

export const PlanetaryDefenseMode: React.FC<PlanetaryDefenseModeProps> = ({
  highScore,
  battleSignalRef,
  onFinishRound,
  onCelebrationBurst,
  onLaikiSpeak,
  onOpenVocabManager,
}) => {
  const [vocabSnap, setVocabSnap] = useState<VocabStateSnapshot>(() => vocabStore.getSnapshot());
  const [phase, setPhase] = useState<'setup' | 'playing' | 'summary'>('setup');

  // 玩法配置
  const [planet, setPlanet] = useState<DefensePlanet>('earth');
  const [categoryFilter, setCategoryFilter] = useState<'all' | VocabCategory>('all');
  const [quizMode, setQuizMode] = useState<DefenseQuizMode>('listen_cn_to_en');
  const [speed, setSpeed] = useState<DefenseSpeed>('slow');

  // 战斗状态（所有 UI 静止固定，绝不抖动！高频陨石飞行只通过 battleSignalRef 驱动 3D 场景）
  const [wave, setWave] = useState(1);
  const [shield, setShield] = useState(MAX_SHIELD);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [defeated, setDefeated] = useState(0);
  const [missedWords, setMissedWords] = useState<VocabWord[]>([]);
  const [revengeQueue, setRevengeQueue] = useState<VocabWord[]>([]);
  const [question, setQuestion] = useState<ActiveQuestion | null>(null);
  const [remainingSec, setRemainingSec] = useState(SPEED_SECONDS.slow);
  const [dangerLevel, setDangerLevel] = useState<'safe' | 'warn' | 'critical'>('safe');
  const [lastBanner, setLastBanner] = useState<{
    ok: boolean;
    word: VocabWord;
    text: string;
  } | null>(null);
  const [isResolving, setIsResolving] = useState(false);

  const usedIdsRef = useRef<Set<string>>(new Set());
  const rafRef = useRef<number | null>(null);
  const progressBarFillRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => vocabStore.subscribe(setVocabSnap), []);

  // 同步当前守护星球到 3D 太空战场
  useEffect(() => {
    battleSignalRef.current.planet = planet;
  }, [planet, battleSignalRef]);

  // 退出或返回配置时清空 3D 陨石
  useEffect(() => {
    battleSignalRef.current.isPlaying = phase === 'playing';
    battleSignalRef.current.shieldRatio = shield / MAX_SHIELD;
  }, [phase, shield, battleSignalRef]);

  const pool = useMemo(
    () => vocabStore.getActiveWords(categoryFilter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vocabSnap, categoryFilter],
  );

  const buildNextQuestion = useCallback(
    (
      activePool: VocabWord[],
      pendingRevenge: VocabWord[],
    ): { q: ActiveQuestion; restRevenge: VocabWord[] } => {
      const fullBackup = vocabStore.getActiveWords('all');
      const source = activePool.length >= 4 ? activePool : fullBackup;

      let target: VocabWord;
      let isRevenge = false;
      const restRevenge = [...pendingRevenge];

      if (restRevenge.length > 0 && Math.random() < 0.65) {
        target = restRevenge.shift()!;
        isRevenge = true;
      } else {
        const fresh = source.filter((w) => !usedIdsRef.current.has(w.id));
        const pickFrom = fresh.length > 0 ? fresh : source;
        if (fresh.length === 0) usedIdsRef.current.clear();
        target = pickFrom[Math.floor(Math.random() * pickFrom.length)];
        usedIdsRef.current.add(target.id);
      }

      if (quizMode === 'phonics_fill') {
        const ph = buildPhonicsChallenge(target);
        return {
          q: { target, options: ph.options, phonicsMasked: ph.masked, isRevenge },
          restRevenge,
        };
      }

      const distractors = shuffle(
        (source.length >= 4 ? source : fullBackup).filter((w) => w.id !== target.id),
      ).slice(0, 3);

      const rawOptions = shuffle([target, ...distractors]).map((w) => ({
        id: w.id,
        label: quizMode === 'en_to_cn' ? `${w.emoji} ${w.meaning}` : w.word,
        isCorrect: w.id === target.id,
      }));

      return {
        q: { target, options: rawOptions, isRevenge },
        restRevenge,
      };
    },
    [quizMode],
  );

  const launchWave = useCallback(
    (nextWave: number, currentRevenge: VocabWord[]) => {
      if (nextWave > TOTAL_WAVES) {
        setPhase('summary');
        return;
      }
      const { q, restRevenge } = buildNextQuestion(pool, currentRevenge);
      setRevengeQueue(restRevenge);
      setWave(nextWave);
      setQuestion(q);
      setRemainingSec(SPEED_SECONDS[speed]);
      setDangerLevel('safe');
      setIsResolving(false);

      battleSignalRef.current.meteorProgress = 0;
      battleSignalRef.current.effectType = 'none';
      if (progressBarFillRef.current) {
        progressBarFillRef.current.style.width = '0%';
      }

      window.setTimeout(() => {
        speechEngine.speakEnglish(q.target.word, q.target.audioFile);
      }, 150);
    },
    [buildNextQuestion, pool, speed, battleSignalRef],
  );

  const finishGame = useCallback(
    (finalScore: number, finalDefeated: number) => {
      battleSignalRef.current.isPlaying = false;
      setPhase('summary');
      onFinishRound(finalScore, finalDefeated);
      if (finalDefeated >= 7) {
        onCelebrationBurst();
        audioEngine.playVictoryFanfare();
        onLaikiSpeak(
          'cheer',
          '来奇为你欢呼！',
          `汪呜！太神准啦！三座轨道激光炮击碎了 ${finalDefeated} 颗来袭小行星，拿到 ${finalScore} 分，成功保卫了${planet === 'earth' ? '蓝色地球' : '火星前哨'}！`,
        );
      }
    },
    [onFinishRound, onCelebrationBurst, onLaikiSpeak, planet, battleSignalRef],
  );

  const trigger3DEffect = useCallback(
    (type: 'laser-hit' | 'shield-hit') => {
      battleSignalRef.current.effectType = type;
      battleSignalRef.current.effectSeq += 1;
    },
    [battleSignalRef],
  );

  const handleMiss = useCallback(
    (target: VocabWord, reason: string) => {
      if (isResolving) return;
      setIsResolving(true);
      audioEngine.playImpactExplosion(0.9);
      // 驱动 3D 场景：燃烧陨石狠狠撞击地球/火星能量护盾，爆出红橙冲击波！
      battleSignalRef.current.meteorProgress = 1;
      trigger3DEffect('shield-hit');
      setCombo(0);
      setLastBanner({
        ok: false,
        word: target,
        text: `${reason} 正确单词：${target.word}（${target.meaning}）`,
      });

      speechEngine.speakEnglish(target.word, target.audioFile);

      setMissedWords((prev) =>
        prev.some((w) => w.id === target.id) ? prev : [...prev, target],
      );
      const nextRevenge = [...revengeQueue, target];
      setRevengeQueue(nextRevenge);

      const nextShield = Math.max(0, shield - 1);
      setShield(nextShield);
      battleSignalRef.current.shieldRatio = nextShield / MAX_SHIELD;

      window.setTimeout(() => {
        if (nextShield <= 0 || wave >= TOTAL_WAVES) {
          finishGame(score, defeated);
        } else {
          launchWave(wave + 1, nextRevenge);
        }
      }, 1750);
    },
    [
      isResolving,
      trigger3DEffect,
      revengeQueue,
      shield,
      wave,
      score,
      defeated,
      finishGame,
      launchWave,
      battleSignalRef,
    ],
  );

  // 高帧率 3D 陨石飞行推进（直接写 ref + 进度条 DOM，React 只在秒数变化时更新，彻底零抖动！）
  useEffect(() => {
    if (phase !== 'playing' || !question || isResolving) return;
    const totalSec = SPEED_SECONDS[speed];
    const durationMs = totalSec * 1000;
    const startAt = performance.now();
    let lastShownSec = totalSec;

    const tick = () => {
      const elapsed = performance.now() - startAt;
      const ratio = Math.min(1, elapsed / durationMs);
      battleSignalRef.current.meteorProgress = ratio;

      if (progressBarFillRef.current) {
        progressBarFillRef.current.style.width = `${(ratio * 100).toFixed(1)}%`;
      }

      const secLeft = Math.max(0, Math.ceil((1 - ratio) * totalSec));
      if (secLeft !== lastShownSec) {
        lastShownSec = secLeft;
        setRemainingSec(secLeft);
        if (ratio > 0.72) setDangerLevel('critical');
        else if (ratio > 0.45) setDangerLevel('warn');
      }

      if (ratio >= 1) {
        handleMiss(question.target, '💥 陨石撞上了行星护盾！');
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [phase, question, isResolving, speed, battleSignalRef, handleMiss]);

  const handlePickOption = (opt: { id: string; label: string; isCorrect: boolean }) => {
    if (!question || isResolving) return;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }

    if (opt.isCorrect) {
      setIsResolving(true);
      audioEngine.playWarp();
      // 驱动 3D 场景：三座轨道防卫卫星同步射出 3 道耀眼激光，在太空当场炸碎陨石！
      trigger3DEffect('laser-hit');

      const nextCombo = combo + 1;
      const speedBonus = Math.round((1 - battleSignalRef.current.meteorProgress) * 60);
      const pts = 100 + speedBonus + nextCombo * 25;
      const nextScore = score + pts;
      const nextDefeated = defeated + 1;

      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      setScore(nextScore);
      setDefeated(nextDefeated);
      vocabStore.markMastered(question.target.id);

      setLastBanner({
        ok: true,
        word: question.target,
        text: `⚡ 三联轨道激光命中炸碎陨石！+${pts} 分 · ${question.target.word} = ${question.target.meaning}`,
      });

      if (nextCombo === 3 || nextCombo === 6) {
        onLaikiSpeak(
          'excited',
          `🔥 ${nextCombo} 连击超级拦截！`,
          `汪呜！${question.target.word}（${question.target.meaning}）一炮粉碎！轨道激光炮火力全开！`,
        );
      }

      window.setTimeout(() => {
        if (wave >= TOTAL_WAVES) {
          finishGame(nextScore, nextDefeated);
        } else {
          launchWave(wave + 1, revengeQueue);
        }
      }, 1300);
    } else {
      handleMiss(question.target, '⚠️ 激光偏离目标，陨石砸中护盾！');
    }
  };

  const handleStartGame = () => {
    if (pool.length < 4 && vocabStore.getActiveWords('all').length < 4) return;
    audioEngine.playWarp();
    usedIdsRef.current.clear();
    setShield(MAX_SHIELD);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setDefeated(0);
    setMissedWords([]);
    setRevengeQueue([]);
    setLastBanner(null);
    battleSignalRef.current.planet = planet;
    battleSignalRef.current.shieldRatio = 1;
    battleSignalRef.current.isPlaying = true;
    setPhase('playing');
    onLaikiSpeak(
      'tip',
      '轨道防卫炮台已上线！',
      `快看屏幕右侧，燃烧的大陨石正冲向${planet === 'earth' ? '地球' : '火星'}！选对英文单词就能齐射三道激光炮把它轰成星尘！`,
    );
    launchWave(1, []);
  };

  return (
    <div className="fixed inset-0 z-25 pointer-events-none flex flex-col justify-between pt-[calc(var(--hud-top)+4px)] pb-4 px-3 sm:px-6">
      {/* ==================== 1. 开战前配置卡 ==================== */}
      {phase === 'setup' && (
        <div className="pointer-events-auto my-auto mx-auto w-full max-w-2xl glass-panel rounded-3xl p-5 sm:p-7 border-2 border-emerald-400/55 shadow-2xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/60 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500/35 to-sky-500/35 border border-emerald-400/60 flex items-center justify-center">
                <Shield className="w-6 h-6 text-emerald-300" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                  🛡️ 3D 行星防御战 · 英语单词快选
                </h2>
                <p className="text-xs sm:text-sm text-sky-200">
                  看 3D 燃烧陨石呼啸来袭，快选正确英语单词启动三座轨道激光炮迎击拦截！
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                audioEngine.playClick();
                onOpenVocabManager();
              }}
              className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/60 text-amber-100 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <BookOpen className="w-4 h-4" />
              <span>管理词库（添加/删除单词）</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-300">1. 选择守护星球</div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'earth', label: '🌍 蓝色地球' },
                    { id: 'mars', label: '🔴 火星基地' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      setPlanet(p.id);
                    }}
                    className={`py-2.5 px-3 rounded-xl text-sm font-bold border cursor-pointer transition-all ${
                      planet === p.id
                        ? 'bg-sky-500/35 border-sky-300 text-white'
                        : 'bg-slate-900/70 border-slate-700 text-slate-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-300">
                2. 选择出题词库（当前匹配 {pool.length} 词）
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'all', label: '✨ 全部词库' },
                    { id: 'space', label: '🪐 太空探索' },
                    { id: 'grade2', label: '📚 二年级/佳音' },
                    { id: 'custom', label: `⭐ 我的词单(${vocabSnap.customWords.length})` },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      setCategoryFilter(c.id);
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                      categoryFilter === c.id
                        ? 'bg-emerald-500/30 border-emerald-400 text-white'
                        : 'bg-slate-900/70 border-slate-700 text-slate-300'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <div className="text-xs font-bold text-slate-300">3. 选择英语闯关题型</div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'listen_cn_to_en', label: '🔊 听音+中文选英文', sub: '最推荐·音形义联动' },
                    { id: 'en_to_cn', label: '📖 看英文选中文', sub: '锻炼快速认读反应' },
                    { id: 'phonics_fill', label: '🔤 自然拼读补字母', sub: '佳音拼写进阶挑战' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      setQuizMode(m.id);
                    }}
                    className={`p-2.5 rounded-xl text-left border cursor-pointer transition-all ${
                      quizMode === m.id
                        ? 'bg-purple-500/30 border-purple-300 text-white'
                        : 'bg-slate-900/70 border-slate-700 text-slate-300'
                    }`}
                  >
                    <div className="text-xs sm:text-sm font-extrabold">{m.label}</div>
                    <div className="text-[10px] text-slate-300/85 mt-0.5">{m.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <div className="text-xs font-bold text-slate-300">4. 陨石飞行速度</div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'slow', label: '🐢 温和启蒙（14 秒）' },
                    { id: 'normal', label: '🚀 标准巡航（10 秒）' },
                    { id: 'fast', label: '⚡ 极速王牌（7 秒）' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      setSpeed(s.id);
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      speed === s.id
                        ? 'bg-amber-500/30 border-amber-400 text-white'
                        : 'bg-slate-900/70 border-slate-700 text-slate-300'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-xs text-amber-200 font-bold flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>历史最高战绩：{highScore} 分</span>
            </div>

            <button
              type="button"
              onClick={handleStartGame}
              className="w-full sm:w-auto px-8 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-500 hover:from-emerald-400 hover:to-indigo-400 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-xl shadow-sky-500/35 cursor-pointer active:scale-95"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>启动三联轨道激光炮 · 开战！</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== 2. 100% 稳固零抖动作战控制台（中间全留给 3D 陨石与地球战场！） ==================== */}
      {phase === 'playing' && question && (
        <>
          {/* 顶部稳固考题与战况面板（固定不动，绝对零抖动！） */}
          <div className="pointer-events-auto mx-auto w-full max-w-4xl space-y-2">
            <div className="glass-panel rounded-2xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-emerald-400/45">
              <div className="flex items-center gap-3">
                <span className="text-xs sm:text-sm font-extrabold text-white">
                  ☄️ 第 {wave}/{TOTAL_WAVES} 波陨石
                </span>
                <div className="flex items-center gap-1" title="行星能量护盾">
                  {Array.from({ length: MAX_SHIELD }).map((_, idx) => (
                    <Shield
                      key={idx}
                      className={`w-4 h-4 ${
                        idx < shield ? 'text-emerald-400 fill-emerald-400/30' : 'text-slate-600'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3">
                {combo >= 2 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/30 border border-amber-400 text-amber-200 text-xs font-extrabold flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    Combo x{combo}
                  </span>
                )}
                <span className="text-sm font-mono font-extrabold text-sky-300">{score} 分</span>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setPhase('setup');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
                >
                  暂停配置
                </button>
              </div>
            </div>

            {/* 静止清晰的激光锁定考题横幅 */}
            <div
              className={`glass-panel rounded-2xl px-4 sm:px-6 py-3 border-2 shadow-xl transition-colors ${
                dangerLevel === 'critical'
                  ? 'bg-rose-950/85 border-rose-400/85'
                  : 'bg-slate-950/85 border-sky-400/60'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center shrink-0">
                    <Crosshair className="w-5 h-5 text-amber-300" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 text-[11px] font-bold text-sky-300">
                      <span>🎯 轨道激光目标锁定</span>
                      {question.isRevenge && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">
                          复仇陨石·再攻一次
                        </span>
                      )}
                    </div>

                    {quizMode === 'listen_cn_to_en' && (
                      <div className="text-xl sm:text-2xl font-extrabold text-white tracking-wide">
                        {question.target.emoji} {question.target.meaning}
                      </div>
                    )}
                    {quizMode === 'en_to_cn' && (
                      <div className="text-2xl sm:text-3xl font-extrabold text-amber-200 tracking-wide">
                        {question.target.word}
                      </div>
                    )}
                    {quizMode === 'phonics_fill' && (
                      <div className="flex items-baseline gap-3">
                        <span className="text-2xl sm:text-3xl font-mono font-extrabold text-sky-200 tracking-widest">
                          {question.phonicsMasked}
                        </span>
                        <span className="text-sm sm:text-base font-bold text-amber-200">
                          ({question.target.emoji} {question.target.meaning})
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => speechEngine.speakEnglish(question.target.word, question.target.audioFile)}
                    className="px-3.5 py-2 rounded-xl bg-sky-500/30 hover:bg-sky-500/50 border border-sky-300/75 text-sky-100 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>再听发音</span>
                  </button>

                  <div
                    className={`px-3 py-1.5 rounded-xl font-mono text-sm font-extrabold border ${
                      dangerLevel === 'critical'
                        ? 'bg-rose-500/35 border-rose-300 text-rose-100'
                        : 'bg-slate-900/80 border-slate-700 text-amber-300'
                    }`}
                  >
                    撞击倒计时 {remainingSec}s
                  </div>
                </div>
              </div>

              {/* 顺滑不抖动的陨石逼近雷达进度条 */}
              <div className="mt-2.5 w-full h-2 rounded-full bg-slate-800/90 overflow-hidden">
                <div
                  ref={progressBarFillRef}
                  className={`h-full ${
                    dangerLevel === 'critical'
                      ? 'bg-rose-500'
                      : dangerLevel === 'warn'
                        ? 'bg-amber-400'
                        : 'bg-gradient-to-r from-emerald-400 to-sky-400'
                  }`}
                  style={{ width: '0%' }}
                />
              </div>
            </div>
          </div>

          {/* 中间区域：100% 透明留白！让孩子毫无遮挡地直视 3D 地球/火星、燃烧陨石逼近与三联轨道激光炮齐射爆炸！ */}
          <div className="flex-1 pointer-events-none" />

          {/* 底部稳固 4 个超大触控能量发射按钮 + 命中例句反馈 */}
          <div className="pointer-events-auto mx-auto w-full max-w-4xl space-y-2">
            {lastBanner && (
              <div
                className={`rounded-2xl px-4 py-2 border text-xs sm:text-sm font-bold flex flex-wrap items-center justify-between gap-2 ${
                  lastBanner.ok
                    ? 'bg-emerald-950/90 border-emerald-400/70 text-emerald-100'
                    : 'bg-rose-950/90 border-rose-400/70 text-rose-100'
                }`}
              >
                <div className="flex items-center gap-2">
                  {lastBanner.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-300 shrink-0" />
                  )}
                  <span>{lastBanner.text}</span>
                </div>
                {lastBanner.word.example && (
                  <span className="text-xs text-sky-200 font-normal">
                    📖 {lastBanner.word.example}（{lastBanner.word.exampleCn}）
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {question.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isResolving}
                  onClick={() => handlePickOption(opt)}
                  className={`py-4 px-3 rounded-2xl border-2 font-extrabold text-base sm:text-xl flex items-center justify-center gap-1.5 shadow-xl cursor-pointer active:scale-95 transition-colors ${
                    isResolving && opt.isCorrect
                      ? 'bg-emerald-500/85 border-white text-white'
                      : 'bg-slate-950/90 hover:bg-sky-500/35 border-sky-400/65 text-white'
                  }`}
                >
                  <Zap className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* ==================== 3. 战报复盘卡 ==================== */}
      {phase === 'summary' && (
        <div className="pointer-events-auto my-auto mx-auto w-full max-w-xl glass-panel rounded-3xl p-6 sm:p-8 border-2 border-amber-400/60 shadow-2xl space-y-5 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-amber-500/20 border border-amber-400/60 text-amber-200 text-xs font-extrabold">
            <Sparkles className="w-4 h-4" />
            <span>行星防御战报结算</span>
          </div>

          <h3 className="text-2xl sm:text-3xl font-extrabold text-white">
            {defeated >= 8
              ? '🏆 传奇星际护卫舰长！'
              : defeated >= 5
                ? '🌟 守护成功，表现超棒！'
                : '🛡️ 护盾修复完成，再来挑战！'}
          </h3>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-slate-900/80 border border-slate-700 p-3">
              <div className="text-xs text-slate-400">总得分</div>
              <div className="text-2xl font-mono font-extrabold text-amber-300">{score}</div>
            </div>
            <div className="rounded-2xl bg-slate-900/80 border border-slate-700 p-3">
              <div className="text-xs text-slate-400">击碎陨石</div>
              <div className="text-2xl font-mono font-extrabold text-emerald-300">
                {defeated}/{TOTAL_WAVES}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-900/80 border border-slate-700 p-3">
              <div className="text-xs text-slate-400">最高连击</div>
              <div className="text-2xl font-mono font-extrabold text-sky-300">x{maxCombo}</div>
            </div>
          </div>

          {missedWords.length > 0 && (
            <div className="text-left rounded-2xl bg-rose-950/40 border border-rose-400/40 p-4 space-y-2">
              <div className="text-xs font-extrabold text-rose-200">
                🎯 本局错词速记卡（点单词再听一遍发音）：
              </div>
              <div className="flex flex-wrap gap-2">
                {missedWords.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => speechEngine.speakEnglish(w.word, w.audioFile)}
                    className="px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-sky-500/30 border border-rose-400/50 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-sky-300" />
                    <span>
                      {w.word} · {w.meaning}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleStartGame}
              className="px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 text-white font-extrabold text-sm flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <RotateCcw className="w-4 h-4" />
              <span>再来一局防御战</span>
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.playClick();
                onOpenVocabManager();
              }}
              className="px-5 py-3 rounded-2xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/60 text-amber-100 font-bold text-sm flex items-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>管理/添加单词</span>
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="px-5 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm cursor-pointer"
            >
              切换难度/词库
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
