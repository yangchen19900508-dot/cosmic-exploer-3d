import React, { useState } from 'react';
import { Rocket, AlertTriangle, CheckCircle2, Minus, Plus, Scale } from 'lucide-react';
import { EP1_CONSTANTS, EP1_EQUIPMENT } from '../../data/episode1Data';
import { speechEngine } from '../../utils/speechEngine';
import { audioEngine } from '../../utils/audioEngine';
import { PreLessonBriefing } from './PreLessonBriefing';

interface Stage1CargoMathProps {
  onComplete: () => void;
}

export const Stage1CargoMath: React.FC<Stage1CargoMathProps> = ({ onComplete }) => {
  const [showLesson, setShowLesson] = useState(true);

  // 生存补给由呦呦自己用乘法算完后加减装载
  const [waterKg, setWaterKg] = useState(45);
  const [foodKg, setFoodKg] = useState(30);
  const [oxygenKg, setOxygenKg] = useState(45);

  // 默认多勾一个重物让呦呦体验配重决策
  const [selectedGear, setSelectedGear] = useState<string[]>([
    'lunar_rover',
    'ice_drill',
    'extra_battery',
  ]);

  const [testResult, setTestResult] = useState<{
    status: 'idle' | 'overweight' | 'under_supply' | 'missing_core' | 'success';
    message: string;
  }>({ status: 'idle', message: '' });

  const [shakeRocket, setShakeRocket] = useState(false);

  const gearWeight = EP1_EQUIPMENT.reduce(
    (sum, item) => (selectedGear.includes(item.id) ? sum + item.weight : sum),
    0,
  );
  const supplyWeight = waterKg + foodKg + oxygenKg;
  const totalWeight = supplyWeight + gearWeight;
  const weightRatio = Math.min(130, (totalWeight / EP1_CONSTANTS.MAX_PAYLOAD_KG) * 100);
  const isOverweight = totalWeight > EP1_CONSTANTS.MAX_PAYLOAD_KG;

  const toggleGear = (id: string) => {
    audioEngine.playClick();
    setTestResult({ status: 'idle', message: '' });
    setSelectedGear((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const adjustSupply = (
    setter: React.Dispatch<React.SetStateAction<number>>,
    delta: number,
    min = 0,
    max = 180,
  ) => {
    audioEngine.playClick();
    setTestResult({ status: 'idle', message: '' });
    setter((v) => Math.max(min, Math.min(max, v + delta)));
  };

  const runWeightTest = () => {
    // 1. 先检查是否超重
    if (totalWeight > EP1_CONSTANTS.MAX_PAYLOAD_KG) {
      const over = totalWeight - EP1_CONSTANTS.MAX_PAYLOAD_KG;
      audioEngine.playImpactExplosion(0.6);
      setShakeRocket(true);
      window.setTimeout(() => setShakeRocket(false), 900);
      setTestResult({
        status: 'overweight',
        message: `💥 轰隆！火箭离地半米又一屁股坐回发射台啦！当前总重 ${totalWeight} kg，比推力上限 1,000 kg 超重了 ${over} kg！快卸掉非必需装备！`,
      });
      speechEngine.speak(
        'ep1_s1_overweight',
        `哎呀，火箭超重了 ${over} 千克，快减掉一件非必需装备吧！`,
        'ep1/ep1_s1_overweight.mp3',
        false,
      );
      return;
    }

    // 2. 检查 6 天生存补给乘法是否达标
    if (
      waterKg < EP1_CONSTANTS.REQUIRED_WATER_KG ||
      foodKg < EP1_CONSTANTS.REQUIRED_FOOD_KG ||
      oxygenKg < EP1_CONSTANTS.REQUIRED_OXYGEN_KG
    ) {
      audioEngine.playClick();
      const hints: string[] = [];
      if (waterKg < EP1_CONSTANTS.REQUIRED_WATER_KG) {
        hints.push(`饮用水不够（6天 × 15kg = ?）`);
      }
      if (foodKg < EP1_CONSTANTS.REQUIRED_FOOD_KG) {
        hints.push(`太空食物不够（6天 × 10kg = ?）`);
      }
      if (oxygenKg < EP1_CONSTANTS.REQUIRED_OXYGEN_KG) {
        hints.push(`氧气罐不够（6天 × 15kg = ?）`);
      }
      setTestResult({
        status: 'under_supply',
        message: `⚠️ 来奇雷达报警：${hints.join('；')}！往返 6 天中途会断补给哦！`,
      });
      speechEngine.speak(
        'ep1_s1_under_supply',
        '汪呜，六天的水、食物或者氧气没带够哦，咱们再用乘法仔细算一遍！',
        'ep1/ep1_s1_under_supply.mp3',
        false,
      );
      return;
    }

    // 3. 检查 3 件核心科研设备是否齐全
    const missingCore = EP1_EQUIPMENT.filter(
      (g) => g.required && !selectedGear.includes(g.id),
    );
    if (missingCore.length > 0) {
      audioEngine.playClick();
      setTestResult({
        status: 'missing_core',
        message: `🔍 漏掉了核心登月装备：「${missingCore.map((m) => m.name).join('、')}」！没有它可完不成南极找水冰和防300°C温差的任务哦！`,
      });
      return;
    }

    // 完美通关！
    audioEngine.playVictoryFanfare();
    setTestResult({
      status: 'success',
      message: `🎉 货舱配重完美通过！总重 ${totalWeight} kg ≤ 1,000 kg（还富余 ${1000 - totalWeight} kg 安全余量），补给与三大核心装备全部齐备！`,
    });
    speechEngine.speak(
      'ep1_s1_success',
      '太厉害啦呦呦舰长！货舱配重完美平衡，数学小达人，咱们进入燃料车间吧！',
      'ep1/ep1_s1_success.mp3',
      false,
    );
  };

  if (showLesson) {
    return (
      <PreLessonBriefing
        badge="第 1 关前置微课堂 · 数学统筹 & 航天天文"
        title="火箭货舱配重：别让火箭超重飞不起来！"
        speaker="commander"
        audioId="ep1_s1_lesson"
        audioFile="ep1/ep1_s1_lesson.mp3"
        fallbackText="第一关任务简报：火箭起飞最大载重上限是一千千克，地月往返六天，每天消耗十五千克水、十千克食物、十五千克氧气。"
        visual={
          <div className="flex flex-wrap items-center justify-center gap-4 text-center py-2">
            <div className="px-4 py-3 rounded-2xl bg-sky-500/15 border border-sky-400/40">
              <div className="text-2xl mb-1">🗓️ 6 天</div>
              <div className="text-xs text-sky-200">地月往返总航程</div>
            </div>
            <div className="text-2xl font-bold text-amber-300">×</div>
            <div className="px-4 py-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/40">
              <div className="text-sm font-bold text-emerald-200">
                💧15kg + 🍱10kg + 🫧15kg
              </div>
              <div className="text-xs text-slate-300 mt-1">每天生存补给</div>
            </div>
            <div className="text-2xl font-bold text-amber-300">+</div>
            <div className="px-4 py-3 rounded-2xl bg-purple-500/15 border border-purple-400/40">
              <div className="text-sm font-bold text-purple-200">🚙 月球车 + ⛏️ 钻探 + 🌡️ 温控</div>
              <div className="text-xs text-slate-300 mt-1">核心登月装备</div>
            </div>
            <div className="text-2xl font-bold text-rose-300">≤ 1,000 kg</div>
          </div>
        }
        bulletPoints={[
          {
            icon: '📐',
            title: '数学乘法先算补给',
            text: '往返 6 天：水每天 15 kg、食物每天 10 kg、氧气每天 15 kg，先算出每样至少要装多少千克！',
          },
          {
            icon: '🌡️',
            title: '月球温差超过 300°C',
            text: '月球没有大气保温，白天 +127°C、夜晚 -173°C，必须带上「温控维生仪」保护呦呦和来奇！',
          },
        ]}
        onStartAction={() => setShowLesson(false)}
      />
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-4">
      {/* 顶部实时重量天平仪 */}
      <div className="glass-panel rounded-3xl p-4 sm:p-5 border border-sky-400/40">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-sky-400" />
            <h3 className="text-base sm:text-lg font-bold text-white">
              火箭货舱实时重量天平（推力上限：1,000 kg）
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLesson(true)}
              className="text-xs px-3 py-1.5 rounded-xl bg-slate-800/80 border border-slate-600 text-sky-200 hover:text-white cursor-pointer"
            >
              重看微课堂
            </button>
            <span
              className={`font-mono text-base sm:text-lg font-extrabold px-3 py-1 rounded-xl border ${
                isOverweight
                  ? 'bg-rose-500/25 border-rose-400 text-rose-200 animate-pulse'
                  : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
              }`}
            >
              {totalWeight} / 1,000 kg
            </span>
          </div>
        </div>

        {/* 动态重量进度条 */}
        <div className="relative h-5 rounded-full bg-slate-900/90 border border-slate-700 overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              isOverweight
                ? 'bg-gradient-to-r from-amber-500 via-rose-500 to-red-600'
                : 'bg-gradient-to-r from-sky-500 via-cyan-400 to-emerald-400'
            }`}
            style={{ width: `${Math.min(100, weightRatio)}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] text-slate-400 mt-1.5 font-mono">
          <span>生存补给：{supplyWeight} kg</span>
          <span>科研装备：{gearWeight} kg</span>
          <span className={isOverweight ? 'text-rose-300 font-bold' : 'text-emerald-300'}>
            {isOverweight
              ? `⚠️ 已超重 ${totalWeight - 1000} kg！`
              : `✅ 剩余安全余量 ${1000 - totalWeight} kg`}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 左侧：6天生存补给乘法配置台 */}
        <div className="glass-panel rounded-3xl p-4 sm:p-5 space-y-3.5 border border-slate-700/70">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-sky-200">📦 步骤 1：计算并装载 6 天生存补给</h4>
            <span className="text-[11px] text-slate-400">每次点按 ±15 / ±10 kg</span>
          </div>

          {[
            {
              label: '💧 饮用水（每天 15 kg × 6 天）',
              val: waterKg,
              step: 15,
              setter: setWaterKg,
              color: 'text-sky-300',
            },
            {
              label: '🍱 太空食物（每天 10 kg × 6 天）',
              val: foodKg,
              step: 10,
              setter: setFoodKg,
              color: 'text-amber-300',
            },
            {
              label: '🫧 生命氧气（每天 15 kg × 6 天）',
              val: oxygenKg,
              step: 15,
              setter: setOxygenKg,
              color: 'text-emerald-300',
            },
          ].map((row) => (
            <div
              key={row.label}
              className="rounded-2xl bg-slate-900/70 border border-slate-700/60 p-3 flex items-center justify-between gap-2"
            >
              <div>
                <div className="text-xs sm:text-sm font-semibold text-white">{row.label}</div>
                <div className={`text-xs font-mono font-bold mt-0.5 ${row.color}`}>
                  当前已装：{row.val} kg
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustSupply(row.setter, -row.step)}
                  className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white flex items-center justify-center cursor-pointer active:scale-95"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => adjustSupply(row.setter, row.step)}
                  className="w-10 h-10 rounded-xl bg-sky-500/30 hover:bg-sky-500/45 border border-sky-400/60 text-white flex items-center justify-center cursor-pointer active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* 右侧：登月装备选择舱 */}
        <div className="glass-panel rounded-3xl p-4 sm:p-5 space-y-3 border border-slate-700/70">
          <h4 className="text-sm font-bold text-purple-200">🛠️ 步骤 2：挑选登月科研装备（点击装入/卸下）</h4>
          <div className="space-y-2">
            {EP1_EQUIPMENT.map((item) => {
              const active = selectedGear.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleGear(item.id)}
                  className={`w-full text-left rounded-2xl p-3 border transition-all flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] ${
                    active
                      ? 'bg-sky-500/20 border-sky-400/70 text-white shadow-md shadow-sky-500/10'
                      : 'bg-slate-900/60 border-slate-700/60 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-2xl shrink-0">{item.icon}</span>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold flex items-center gap-1.5">
                        <span>{item.name}</span>
                        {item.required && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200 border border-amber-400/40">
                            任务必备
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">{item.reason}</div>
                    </div>
                  </div>
                  <span className="font-mono text-xs sm:text-sm font-bold text-sky-300 shrink-0">
                    {item.weight} kg
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 底部试飞称重反馈与下一步 */}
      <div className="glass-panel rounded-3xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 border border-sky-400/35">
        <div className="flex items-center gap-3 flex-1">
          <img
            src="./assets/expedition/laiki_hero.jpg"
            alt="来奇"
            className={`w-12 h-12 rounded-2xl object-cover border-2 border-sky-400/60 shrink-0 transition-transform ${
              shakeRocket ? 'animate-bounce' : ''
            }`}
          />
          <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            {testResult.status === 'idle' ? (
              <span>🐶 来奇：“呦呦舰长，算好 6 天补给再选好装备，点击右边按钮测一下火箭能不能顺利起飞吧！”</span>
            ) : (
              <span
                className={
                  testResult.status === 'success'
                    ? 'text-emerald-200 font-semibold'
                    : 'text-amber-200 font-semibold'
                }
              >
                {testResult.message}
              </span>
            )}
          </div>
        </div>

        {testResult.status === 'success' ? (
          <button
            type="button"
            onClick={onComplete}
            className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/30 cursor-pointer active:scale-95 shrink-0"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>前往第 2 关：燃料与着陆整备 →</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={runWeightTest}
            className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/25 cursor-pointer active:scale-95 shrink-0"
          >
            {isOverweight ? <AlertTriangle className="w-4.5 h-4.5" /> : <Rocket className="w-4.5 h-4.5" />}
            <span>启动称重起飞测试</span>
          </button>
        )}
      </div>
    </div>
  );
};
