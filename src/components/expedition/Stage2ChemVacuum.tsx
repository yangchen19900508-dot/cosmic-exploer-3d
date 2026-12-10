import React, { useState } from 'react';
import { Flame, CheckCircle2, Minus, Plus, FlaskConical, ShieldCheck } from 'lucide-react';
import { speechEngine } from '../../utils/speechEngine';
import { audioEngine } from '../../utils/audioEngine';
import { PreLessonBriefing } from './PreLessonBriefing';

interface Stage2ChemVacuumProps {
  onComplete: () => void;
}

export const Stage2ChemVacuum: React.FC<Stage2ChemVacuumProps> = ({ onComplete }) => {
  const [showLesson, setShowLesson] = useState(true);

  // 实验 A：液氢(蓝球)与液氧(红球) 2:1 倍比灌注
  const [h2Tanks, setH2Tanks] = useState(6);
  const [o2Tanks, setO2Tanks] = useState(1);
  const [fuelState, setFuelState] = useState<'idle' | 'smoke' | 'clean_fire'>('idle');

  // 实验 B：月球真空着陆装备选型
  const [selectedModules, setSelectedModules] = useState<string[]>(['retro_rocket']);
  const [vacuumState, setVacuumState] = useState<'idle' | 'chute_fail' | 'need_two' | 'ok'>('idle');

  const testFuelEngine = () => {
    // 要求严格满足 2:1 且推力充足（至少 6 罐液氢 + 3 罐液氧）
    if (h2Tanks >= 6 && h2Tanks === o2Tanks * 2) {
      audioEngine.playWarp();
      setFuelState('clean_fire');
    } else {
      audioEngine.playImpactExplosion(0.5);
      setFuelState('smoke');
      speechEngine.speak(
        'ep1_s2_wrong_ratio',
        '引擎冒黑烟啦！记住口诀：两份蓝色液氢配一份红色液氧！',
        'ep1/ep1_s2_wrong_ratio.mp3',
        false,
      );
    }
  };

  const toggleModule = (id: string) => {
    audioEngine.playClick();
    setVacuumState('idle');
    setSelectedModules((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id],
    );
  };

  const testVacuumChamber = () => {
    if (selectedModules.includes('parachute')) {
      audioEngine.playImpactExplosion(0.45);
      setVacuumState('chute_fail');
      speechEngine.speak(
        'ep1_s2_wrong_chute',
        '哈哈！月球上没有空气，大降落伞像软布一样直接掉在地上啦！必须换上反推火箭引擎！',
        'ep1/ep1_s2_wrong_chute.mp3',
        false,
      );
      return;
    }
    if (
      selectedModules.includes('retro_rocket') &&
      selectedModules.includes('thermal_armor')
    ) {
      audioEngine.playChime();
      setVacuumState('ok');
      return;
    }
    audioEngine.playClick();
    setVacuumState('need_two');
  };

  const allReady = fuelState === 'clean_fire' && vacuumState === 'ok';

  const handleLaunchClick = () => {
    audioEngine.playVictoryFanfare();
    speechEngine.speak(
      'ep1_s2_success',
      '液氢液氧二比一配比精准达标，反推着陆引擎与温控外甲全部就位！倒计时，三、二、一，点火升空！',
      'ep1/ep1_s2_success.mp3',
      false,
    );
    window.setTimeout(() => {
      onComplete();
    }, 1100);
  };

  if (showLesson) {
    return (
      <PreLessonBriefing
        badge="第 2 关前置微课堂 · 乐高式轻化学 & 真空物理"
        title="火箭喝什么“饮料”？月球上降落伞有用吗？"
        speaker="commander"
        audioId="ep1_s2_lesson_chem"
        audioFile="ep1/ep1_s2_lesson_chem.mp3"
        fallbackText="两个蓝色液氢球配一个红色液氧大球，点燃后推力超大，尾气变成纯净水滴；月球是真空，降落伞兜不住风。"
        visual={
          <div className="flex flex-wrap items-center justify-center gap-4 py-2">
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-sky-500/15 border border-sky-400/40">
              <span className="w-6 h-6 rounded-full bg-sky-400 shadow-lg shadow-sky-400/60 inline-block" />
              <span className="w-6 h-6 rounded-full bg-sky-400 shadow-lg shadow-sky-400/60 inline-block" />
              <span className="text-xs font-bold text-sky-200">2 份液氢</span>
            </div>
            <span className="text-xl font-bold text-white">+</span>
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-rose-500/15 border border-rose-400/40">
              <span className="w-8 h-8 rounded-full bg-rose-500 shadow-lg shadow-rose-500/60 inline-block" />
              <span className="text-xs font-bold text-rose-200">1 份液氧</span>
            </div>
            <span className="text-xl font-bold text-amber-300">🔥→</span>
            <div className="px-4 py-2.5 rounded-2xl bg-cyan-500/20 border border-cyan-300/60 text-xs font-bold text-cyan-100">
              🚀 超级蓝白推力 + 💧 纯净水滴！
            </div>
          </div>
        }
        bulletPoints={[
          {
            icon: '🧪',
            title: '化学口诀：2 蓝配 1 红',
            text: '液氢（蓝球）和液氧（红球）必须严格按照 2 比 1 灌注（比如 6 罐氢配 3 罐氧），比例错了引擎会咳嗽冒黑烟！',
          },
          {
            icon: '🪂',
            title: '物理秘密：月球是真空',
            text: '降落伞在地球靠“空气托举”才能慢慢飘下来；月球没有一丝空气，降落伞完全兜不住风，必须靠反推火箭！',
          },
        ]}
        onStartAction={() => setShowLesson(false)}
      />
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 实验 A：分子积木燃料调配台 */}
        <div className="glass-panel rounded-3xl p-5 border border-sky-400/40 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-sky-400" />
              实验 1：液氢液氧 2:1 分子积木台
            </h3>
            <button
              type="button"
              onClick={() => setShowLesson(true)}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 text-sky-300 cursor-pointer"
            >
              重听原理
            </button>
          </div>

          {/* 可视化分子球展示槽 */}
          <div className="rounded-2xl bg-slate-950/80 border border-slate-700/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-sky-300">🔵 液氢储罐（需 ≥ 6 罐）：{h2Tanks} 罐</div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setFuelState('idle');
                    setH2Tanks((v) => Math.max(2, v - 2));
                  }}
                  className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-600 text-white flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setFuelState('idle');
                    setH2Tanks((v) => Math.min(8, v + 2));
                  }}
                  className="w-8 h-8 rounded-lg bg-sky-500/30 border border-sky-400 text-white flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: h2Tanks }).map((_, i) => (
                <span
                  key={i}
                  className="w-7 h-7 rounded-full bg-gradient-to-br from-sky-300 to-blue-600 border border-white/50 shadow-md shadow-sky-400/50 flex items-center justify-center text-[10px] font-bold text-white"
                >
                  H
                </span>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-800">
              <div className="text-xs font-bold text-rose-300">🔴 液氧储罐（配比 2:1）：{o2Tanks} 罐</div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setFuelState('idle');
                    setO2Tanks((v) => Math.max(1, v - 1));
                  }}
                  className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-600 text-white flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setFuelState('idle');
                    setO2Tanks((v) => Math.min(6, v + 1));
                  }}
                  className="w-8 h-8 rounded-lg bg-rose-500/30 border border-rose-400 text-white flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: o2Tanks }).map((_, i) => (
                <span
                  key={i}
                  className="w-9 h-9 rounded-full bg-gradient-to-br from-rose-400 to-red-600 border border-white/50 shadow-md shadow-rose-500/50 flex items-center justify-center text-xs font-bold text-white"
                >
                  O
                </span>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={testFuelEngine}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-sky-500/35 to-cyan-500/35 hover:from-sky-500/50 hover:to-cyan-500/50 border border-sky-400/70 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
          >
            <Flame className="w-4 h-4 text-amber-300" />
            <span>点火试车检验燃料配比</span>
          </button>

          {fuelState === 'clean_fire' && (
            <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400/60 p-3 text-xs text-emerald-100 leading-relaxed">
              🔥 <strong>轰——耀眼蓝白尾焰喷涌而出！</strong> {h2Tanks} 罐液氢 + {o2Tanks} 罐液氧完美达成 2:1 黄金比例，排气管凝结出亮晶晶的纯净水滴 💧！
            </div>
          )}
          {fuelState === 'smoke' && (
            <div className="rounded-2xl bg-amber-500/20 border border-amber-400/60 p-3 text-xs text-amber-100 leading-relaxed">
              💨 <strong>噗噗冒黑烟！</strong> 目前是 {h2Tanks} : {o2Tanks}，不符合 2:1（且飞往月球至少需要 6 罐液氢）。算算 {h2Tanks} 除以 2 等于几？
            </div>
          )}
        </div>

        {/* 实验 B：月球真空着陆模块选型 */}
        <div className="glass-panel rounded-3xl p-5 border border-purple-400/40 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-purple-400" />
            实验 2：月球真空着陆装备选型（选 2 项）
          </h3>

          <div className="space-y-2.5">
            {[
              {
                id: 'parachute',
                icon: '🪂',
                name: '超巨型红白降落伞',
                desc: '靠空气阻力撑开伞面减速（神舟飞船返回地球时用它！）',
              },
              {
                id: 'retro_rocket',
                icon: '🔥',
                name: '可控反推火箭引擎',
                desc: '向下高速喷射燃气，利用反作用力在真空里稳稳刹车',
              },
              {
                id: 'thermal_armor',
                icon: '🛡️',
                name: '多层反射隔热外甲',
                desc: '反射月球毒辣阳光与极寒辐射，保护舱内仪器',
              },
            ].map((mod) => {
              const active = selectedModules.includes(mod.id);
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => toggleModule(mod.id)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-center gap-3 cursor-pointer active:scale-[0.99] ${
                    active
                      ? 'bg-purple-500/25 border-purple-400 text-white'
                      : 'bg-slate-900/65 border-slate-700/60 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span className="text-2xl">{mod.icon}</span>
                  <div>
                    <div className="text-xs sm:text-sm font-bold">{mod.name}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{mod.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={testVacuumChamber}
            className="w-full py-3 rounded-2xl bg-purple-500/30 hover:bg-purple-500/45 border border-purple-400/70 text-white font-bold text-sm cursor-pointer active:scale-[0.98]"
          >
            🧪 放进月球真空模拟舱测试
          </button>

          {vacuumState === 'chute_fail' && (
            <div className="rounded-2xl bg-rose-500/20 border border-rose-400/60 p-3 text-xs text-rose-100 leading-relaxed">
              🪂❌ <strong>噗通！降落伞像一块湿抹布直接垂下来掉在地上啦！</strong>
              月球表面完全没有空气，降落伞兜不住风哦！快取消降落伞，换上真正适合真空的装备！
            </div>
          )}
          {vacuumState === 'need_two' && (
            <div className="rounded-2xl bg-amber-500/20 border border-amber-400/60 p-3 text-xs text-amber-100">
              💡 提示：月球既需要「真空刹车神器」，又需要抵御剧烈温差的「外甲」哦，把这两项都选上！
            </div>
          )}
          {vacuumState === 'ok' && (
            <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400/60 p-3 text-xs text-emerald-100 leading-relaxed">
              ✅ <strong>真空模拟测试满分通过！</strong> 反推引擎完美抵消 1/6g 下坠速度，隔热外甲稳稳挡住 300°C 温差！
            </div>
          )}
        </div>
      </div>

      {/* 终极点火发射台按钮 */}
      <div className="glass-panel rounded-3xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 border border-amber-400/45">
        <div className="flex items-center gap-3">
          <img
            src="./assets/expedition/youyou_hero.jpg"
            alt="呦呦舰长"
            className="w-12 h-12 rounded-2xl object-cover border-2 border-amber-400/70"
          />
          <div className="text-xs sm:text-sm text-slate-200">
            {allReady ? (
              <span className="text-amber-200 font-bold">
                🚀 全部地球整备 100% 就绪！呦呦舰长，请亲自按下点火按钮，解锁第一幕电影大片！
              </span>
            ) : (
              <span>请先完成上方【实验 1 液氢液氧配比】与【实验 2 月球真空测试】，即可点燃主引擎！</span>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={!allReady}
          onClick={handleLaunchClick}
          className={`w-full sm:w-auto px-8 py-3.5 rounded-2xl font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 transition-all shrink-0 ${
            allReady
              ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 text-white shadow-xl shadow-orange-500/40 cursor-pointer animate-pulse active:scale-95'
              : 'bg-slate-800 border border-slate-700 text-slate-500 cursor-not-allowed'
          }`}
        >
          <CheckCircle2 className="w-5 h-5" />
          <span>3、2、1，点火升空！</span>
        </button>
      </div>
    </div>
  );
};
