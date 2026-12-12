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

interface PlanetaryDefenseModeProps {
  highScore: number;
  onFinishRound: (score: number, defeatedCount: number) => void;
  onCelebrationBurst: () => void;
  onLaikiSpeak: (mood: 'excited' | 'wow' | 'tip' | 'cheer', title: string, text: string) => void;
  onOpenVocabManager: () => void;
  onSelectDefensePlanet: (planet: DefensePlanet) => void;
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
  // 优先挖中间的元音字母，最贴合二年级自然拼读规律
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
  onFinishRound,
  onCelebrationBurst,
  onLaikiSpeak,
  onOpenVocabManager,
  onSelectDefensePlanet,
}) => {
  const [vocabSnap, setVocabSnap] = useState<VocabStateSnapshot>(() => vocabStore.getSnapshot());
  const [phase, setPhase] = useState<'setup' | 'playing' | 'summary'>('setup');

  // 玩法配置
  const [planet, setPlanet] = useState<DefensePlanet>('earth');
  const [categoryFilter, setCategoryFilter] = useState<'all' | VocabCategory>('all');
  const [quizMode, setQuizMode] = useState<DefenseQuizMode>('listen_cn_to_en');
  const [speed, setSpeed] = useState<DefenseSpeed>('slow');

  // 战斗状态
  const [wave, setWave] = useState(1);
  const [shield, setShield] = useState(MAX_SHIELD);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [defeated, setDefeated] = useState(0);
  const [missedWords, setMissedWords] = useState<VocabWord[]>([]);
  const [revengeQueue, setRevengeQueue] = useState<VocabWord[]>([]);
  const [question, setQuestion] = useState<ActiveQuestion | null>(null);
  const [meteorProgress, setMeteorProgress] = useState(0); // 0 远空 -> 100 撞击护盾
  const [shotEffect, setShotEffect] = useState<'none' | 'laser-hit' | 'shield-hit'>('none');
  const [lastBanner, setLastBanner] = useState<{
    ok: boolean;
    word: VocabWord;
    text: string;
  } | null>(null);
  const [isResolving, setIsResolving] = useState(false);

  const usedIdsRef = useRef<Set<string>>(new Set());
  const timerRef = useRef<number | null>(null);

  useEffect(() => vocabStore.subscribe(setVocabSnap), []);

  const pool = useMemo(
    () => vocabStore.getActiveWords(categoryFilter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vocabSnap, categoryFilter],
  );

  const buildNextQuestion = useCallback(
    (activePool: VocabWord[], pendingRevenge: VocabWord[]): { q: ActiveQuestion; restRevenge: VocabWord[] } => {
      const fullBackup = vocabStore.getActiveWords('all');
      const source = activePool.length >= 4 ? activePool : fullBackup;

      let target: VocabWord;
      let isRevenge = false;
      let restRevenge = [...pendingRevenge];

      // 优先从错词“复仇陨石队列”抽题，科学间隔复习！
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
      setMeteorProgress(0);
      setShotEffect('none');
      setIsResolving(false);

      // 陨石锁定时自动播放纯正美式真人发音
      window.setTimeout(() => {
        speechEngine.speakEnglish(q.target.word, q.target.audioFile);
      }, 160);
    },
    [buildNextQuestion, pool],
  );

  // 陨石逼近倒计时推进
  useEffect(() => {
    if (phase !== 'playing' || !question || isResolving) return;
    const durationMs = SPEED_SECONDS[speed] * 1000;
    const startAt = performance.now();

    const tick = () => {
      const elapsed = performance.now() - startAt;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setMeteorProgress(pct);

      if (pct >= 100) {
        // 陨石撞击行星护盾！
        handleMiss(question.target, '⏰ 陨石撞上护盾啦！记住这个词，下波再来复仇！');
        return;
      }
      timerRef.current = window.requestAnimationFrame(tick);
    };

    timerRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (timerRef.current !== null) {
        window.cancelAnimationFrame(timerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, question, isResolving, speed]);

  const finishGame = useCallback(
    (finalScore: number, finalDefeated: number) => {
      setPhase('summary');
      onFinishRound(finalScore, finalDefeated);
      if (finalDefeated >= 7) {
        onCelebrationBurst();
        audioEngine.playVictoryFanfare();
        onLaikiSpeak(
          'cheer',
          '来奇为你欢呼！',
          `汪呜！太神准啦！你用英语激光拦截了 ${finalDefeated} 颗小行星，拿到 ${finalScore} 分，成功守住了${planet === 'earth' ? '蓝色地球' : '火星前哨'}！`,
        );
      }
    },
    [onFinishRound, onCelebrationBurst, onLaikiSpeak, planet],
  );

  const handleMiss = (target: VocabWord, reason: string) => {
    if (isResolving) return;
    setIsResolving(true);
    audioEngine.playImpactExplosion(0.75);
    setShotEffect('shield-hit');
    setCombo(0);
    setLastBanner({
      ok: false,
      word: target,
      text: `${reason} 正确答案：${target.word}（${target.meaning}）`,
    });

    // 读一遍正确发音加深印象，并放入“复仇陨石队列”
    speechEngine.speakEnglish(target.word, target.audioFile);

    setMissedWords((prev) =>
      prev.some((w) => w.id === target.id) ? prev : [...prev, target],
    );
    const nextRevenge = [...revengeQueue, target];
    setRevengeQueue(nextRevenge);

    const nextShield = Math.max(0, shield - 1);
    setShield(nextShield);

    window.setTimeout(() => {
      if (nextShield <= 0 || wave >= TOTAL_WAVES) {
        finishGame(score, defeated);
      } else {
        launchWave(wave + 1, nextRevenge);
      }
    }, 1850);
  };

  const handlePickOption = (opt: { id: string; label: string; isCorrect: boolean }) => {
    if (!question || isResolving) return;
    if (timerRef.current !== null) {
      window.cancelAnimationFrame(timerRef.current);
    }

    if (opt.isCorrect) {
      setIsResolving(true);
      audioEngine.playWarp();
      setShotEffect('laser-hit');

      const nextCombo = combo + 1;
      const bonus = Math.round((100 - meteorProgress) * 0.6) + nextCombo * 25;
      const nextScore = score + 100 + bonus;
      const nextDefeated = defeated + 1;

      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      setScore(nextScore);
      setDefeated(nextDefeated);
      vocabStore.markMastered(question.target.id);

      setLastBanner({
        ok: true,
        word: question.target,
        text: `⚡ 精准命中！+${100 + bonus} 分 · ${question.target.word} = ${question.target.meaning}`,
      });

      if (nextCombo === 3 || nextCombo === 6) {
        onLaikiSpeak(
          'excited',
          `🔥 ${nextCombo} 连击超级护盾！`,
          `汪呜！${question.target.word}（${question.target.meaning}）秒答拦截！你的英语雷达反应比光速还快！`,
        );
      }

      window.setTimeout(() => {
        if (wave >= TOTAL_WAVES) {
          finishGame(nextScore, nextDefeated);
        } else {
          launchWave(wave + 1, revengeQueue);
        }
      }, 1150);
    } else {
      handleMiss(question.target, '💥 激光打偏啦！');
    }
  };

  const handleStartGame = () => {
    if (pool.length < 4 && vocabStore.getActiveWords('all').length < 4) {
      return;
    }
    audioEngine.playWarp();
    onSelectDefensePlanet(planet);
    usedIdsRef.current.clear();
    setShield(MAX_SHIELD);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setDefeated(0);
    setMissedWords([]);
    setRevengeQueue([]);
    setLastBanner(null);
    setPhase('playing');
    onLaikiSpeak(
      'tip',
      '行星防御战开启！',
      `雷达锁定！小行星正朝${planet === 'earth' ? '地球' : '火星'}飞来，听清美式英语发音、快选正确单词启动轨道激光炮！`,
    );
    launchWave(1, []);
  };

  return (
    <div className="fixed inset-0 z-25 pointer-events-none flex flex-col justify-between pt-[calc(var(--hud-top)+4px)] pb-5 px-3 sm:px-6">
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
                  🛡️ 行星防御战 · 英语单词快选
                </h2>
                <p className="text-xs sm:text-sm text-sky-200">
                  听美式真人发音，快选正确单词发射轨道离子炮轰碎来袭陨石！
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
            {/* 守护星球 */}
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
                      onSelectDefensePlanet(p.id);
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

            {/* 词库范围 */}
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

            {/* 答题模式 */}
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

            {/* 陨石速度 */}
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
              <span>启动轨道防卫炮 · 开战！</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== 2. 实时 3D 护星作战 HUD ==================== */}
      {phase === 'playing' && question && (
        <>
          {/* 顶部战况条 */}
          <div className="pointer-events-auto mx-auto w-full max-w-4xl glass-panel rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-emerald-400/45">
            <div className="flex items-center gap-3">
              <span className="text-xs sm:text-sm font-extrabold text-white">
                波次 {wave}/{TOTAL_WAVES}
              </span>
              <div className="flex items-center gap-1">
                {Array.from({ length: MAX_SHIELD }).map((_, idx) => (
                  <Shield
                    key={idx}
                    className={`w-4 h-4 transition-all ${
                      idx < shield ? 'text-emerald-400 fill-emerald-400/30' : 'text-slate-600'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              {combo >= 2 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/30 border border-amber-400 text-amber-200 text-xs font-extrabold flex items-center gap-1 animate-bounce">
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
                返回配置
              </button>
            </div>
          </div>

          {/* 中央来袭陨石动态轨道雷达区（透出背后的真实 3D 地球/火星！） */}
          <div className="relative flex-1 flex items-center justify-center my-2">
            {/* 轨道激光束特效 */}
            {shotEffect === 'laser-hit' && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-2 h-64 bg-gradient-to-t from-cyan-400 via-white to-amber-300 rounded-full blur-[1px] shadow-[0_0_40px_#38bdf8] animate-ping" />
              </div>
            )}

            {/* 护盾受击红光 */}
            {shotEffect === 'shield-hit' && (
              <div className="absolute inset-0 rounded-3xl border-4 border-rose-500/80 bg-rose-500/15 animate-pulse pointer-events-none" />
            )}

            {/* 逼近中的燃烧陨石目标卡 */}
            <div
              className="pointer-events-auto transition-transform duration-100"
              style={{
                transform: `translateY(${(meteorProgress - 45) * 1.15}px) scale(${0.86 + meteorProgress * 0.0038})`,
              }}
            >
              <div
                className={`rounded-3xl px-6 py-4 border-2 shadow-2xl text-center backdrop-blur-md transition-all ${
                  shotEffect === 'laser-hit'
                    ? 'bg-emerald-500/40 border-emerald-300 scale-110'
                    : meteorProgress > 72
                      ? 'bg-rose-950/90 border-rose-400 shadow-rose-500/40'
                      : 'bg-slate-950/88 border-amber-400/75 shadow-amber-500/30'
                }`}
              >
                <div className="flex items-center justify-center gap-2 mb-1">
                  <span className="text-xl">{shotEffect === 'laser-hit' ? '💥' : '☄️'}</span>
                  {question.isRevenge && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500 text-white font-extrabold">
                      复仇陨石·再战一次！
                    </span>
                  )}
                  <span className="text-xs font-mono text-amber-300 font-bold">
                    距撞击 {Math.max(0, Math.ceil(((100 - meteorProgress) / 100) * SPEED_SECONDS[speed]))}s
                  </span>
                </div>

                {/* 题目展示 */}
                {quizMode === 'listen_cn_to_en' && (
                  <div className="text-2xl sm:text-3xl font-extrabold text-white tracking-wide">
                    {question.target.emoji} {question.target.meaning}
                  </div>
                )}
                {quizMode === 'en_to_cn' && (
                  <div className="text-3xl sm:text-4xl font-extrabold text-amber-200 tracking-wide">
                    {question.target.word}
                  </div>
                )}
                {quizMode === 'phonics_fill' && (
                  <div className="space-y-1">
                    <div className="text-3xl sm:text-4xl font-mono font-extrabold text-sky-200 tracking-widest">
                      {question.phonicsMasked}
                    </div>
                    <div className="text-sm font-bold text-amber-200">
                      {question.target.emoji} {question.target.meaning}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => speechEngine.speakEnglish(question.target.word, question.target.audioFile)}
                  className="mt-2.5 px-4 py-1.5 rounded-full bg-sky-500/30 hover:bg-sky-500/50 border border-sky-300/70 text-sky-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>再听一遍美式发音</span>
                </button>

                {/* 陨石逼近进度条 */}
                <div className="mt-3 w-56 sm:w-64 h-2 rounded-full bg-slate-800 overflow-hidden mx-auto">
                  <div
                    className={`h-full transition-all ${
                      meteorProgress > 72 ? 'bg-rose-500' : 'bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-400'
                    }`}
                    style={{ width: `${meteorProgress}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 底部 4 个超大触控能量发射按钮 + 实时例句反馈 */}
          <div className="pointer-events-auto mx-auto w-full max-w-4xl space-y-2.5">
            {lastBanner && (
              <div
                className={`rounded-2xl px-4 py-2.5 border text-xs sm:text-sm font-bold flex flex-wrap items-center justify-between gap-2 ${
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
                  className={`py-4 px-3 rounded-2xl border-2 font-extrabold text-base sm:text-xl flex items-center justify-center gap-1.5 shadow-xl cursor-pointer active:scale-95 transition-all ${
                    isResolving && opt.isCorrect
                      ? 'bg-emerald-500/80 border-white text-white scale-[1.03]'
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
            {defeated >= 8 ? '🏆 传奇星际护卫舰长！' : defeated >= 5 ? '🌟 守护成功，表现超棒！' : '🛡️ 护盾修复完成，再来挑战！'}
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

          {/* 错词一键听音复盘 */}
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
