import React, { useState } from 'react';
import { Sun, Zap, Pickaxe, CheckCircle2, Sparkles } from 'lucide-react';
import { speechEngine } from '../../utils/speechEngine';
import { audioEngine } from '../../utils/audioEngine';
import { PreLessonBriefing } from './PreLessonBriefing';

interface Stage4IceElectrolysisProps {
  onComplete: () => void;
}

export const Stage4IceElectrolysis: React.FC<Stage4IceElectrolysisProps> = ({ onComplete }) => {
  const [showLesson, setShowLesson] = useState(true);
  const [iceCollected, setIceCollected] = useState(0); // 0 -> 3
  const [waterMelted, setWaterMelted] = useState(false);
  const [oxygenPercent, setOxygenPercent] = useState(0); // 0 -> 100
  const [tip, setTip] = useState('步骤 1：点击下方按钮，指挥小狗来奇在南极永久阴影坑钻取 3 块远古水冰！');

  const handleDrillIce = () => {
    if (iceCollected >= 3) return;
    audioEngine.playClick();
    const next = iceCollected + 1;
    setIceCollected(next);
    if (next < 3) {
      setTip(`⛏️ 钻取成功！已采集 ${next}/3 块南极永冻水冰，再钻 ${3 - next} 块！`);
    } else {
      audioEngine.playChime();
      setTip('🧊 3 块远古水冰全部入炉！步骤 2：开启【太阳能熔冰炉】，把 -180°C 的冰融化成液态水！');
    }
  };

  const handleMeltIce = () => {
    if (iceCollected < 3) {
      audioEngine.playClick();
      setTip('⛏️ 熔冰炉还是空的哦，先采集满 3 块水冰再加热！');
      return;
    }
    if (waterMelted) return;
    audioEngine.playWarp();
    setWaterMelted(true);
    setTip('💧 冰块已融化成晶莹的液态水（H₂O）！步骤 3：连续点击【通电拆分子】，把水拆成氧气和氢气！');
  };

  const handleElectrolyze = () => {
    if (!waterMelted) {
      audioEngine.playClick();
      setTip('🧊 冰块硬邦邦的还拆不动呢！先点击太阳能熔冰炉把它融化成水！');
      speechEngine.speak(
        'ep1_s4_tip_melt',
        '汪呜，冰块硬邦邦的电流拆不动，先用太阳能把它融化成液态水吧！',
        'ep1/ep1_s4_tip_melt.mp3',
        false,
      );
      return;
    }
    if (oxygenPercent >= 100) return;

    audioEngine.playSelectPlanet();
    const next = Math.min(100, oxygenPercent + 20);
    setOxygenPercent(next);

    if (next >= 100) {
      audioEngine.playVictoryFanfare();
      setTip('🌟 基地氧气罐 100% 充满，返程氢气燃料同时加满，月球南极灯塔正式点亮！');
      speechEngine.speak(
        'ep1_s4_success',
        '水冰电解制氧全面启动！基地氧气罐已充满百分之百，恭喜呦呦舰长与来奇圆满完成登月首航！',
        'ep1/ep1_s4_success.mp3',
        false,
      );
    } else {
      setTip(`⚡ 电流正在把水分子拆成 🟢 氧气泡 + 🔵 氢气泡！当前氧气充能：${next}%`);
    }
  };

  if (showLesson) {
    return (
      <PreLessonBriefing
        badge="第 4 关前置微课堂 · 南极水冰天文 & 电解水化学魔术"
        title="把亿年冰块变成救命氧气与返程燃料！"
        speaker="commander"
        audioId="ep1_s4_lesson"
        audioFile="ep1/ep1_s4_lesson.mp3"
        fallbackText="月球南极永久阴影坑藏着珍贵水冰；先用太阳能加热融化，再通电就能像拆积木一样把水分子拆回氧气和氢气！"
        visual={
          <div className="flex flex-wrap items-center justify-center gap-3 py-2 text-xs font-bold">
            <div className="px-3.5 py-2.5 rounded-2xl bg-sky-500/15 border border-sky-400/40 text-sky-200">
              🧊 南极水冰
            </div>
            <span className="text-amber-300">☀️ 加热 →</span>
            <div className="px-3.5 py-2.5 rounded-2xl bg-blue-500/20 border border-blue-400/45 text-blue-100">
              💧 液态水 (2蓝+1红)
            </div>
            <span className="text-yellow-300">⚡ 通电拆开 →</span>
            <div className="px-3.5 py-2.5 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-100">
              🫧 救命氧气 + 🚀 返程液氢！
            </div>
          </div>
        }
        bulletPoints={[
          {
            icon: '🌗',
            title: '为什么月球南极有冰？',
            text: '南极深坑底部亿万年照不到太阳，温度低至 -180°C，陨石带来的水分子在这里冻成了珍贵的永久水冰！',
          },
          {
            icon: '⚡',
            title: '化学可逆魔法：拼与拆',
            text: '出发时我们把 2 氢 + 1 氧“拼”成水释放能量；现在用太阳能发电把水“拆”回氧气呼吸、氢气返航！',
          },
        ]}
        onStartAction={() => setShowLesson(false)}
      />
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-4">
      {/* 顶部南极制氧站可视化流水线 */}
      <div className="glass-panel rounded-3xl p-5 border border-teal-400/45 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-teal-300" />
            月球南极 · 水冰电解制氧前哨站
          </h3>
          <button
            type="button"
            onClick={() => setShowLesson(true)}
            className="text-xs px-3 py-1 rounded-xl bg-slate-800 text-sky-300 cursor-pointer"
          >
            重看微课堂
          </button>
        </div>

        {/* 三步互动设备卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* 步骤 1：采冰 */}
          <div
            className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 ${
              iceCollected >= 3
                ? 'bg-emerald-500/15 border-emerald-400/60'
                : 'bg-slate-900/75 border-sky-400/45'
            }`}
          >
            <div>
              <div className="text-xs font-bold text-sky-300 mb-1">步骤 1 · 南极钻冰</div>
              <div className="text-3xl my-2 text-center">
                {Array.from({ length: 3 })
                  .map((_, i) => (i < iceCollected ? '🧊' : '⬜'))
                  .join(' ')}
              </div>
              <p className="text-[11px] text-slate-300 text-center">已采集 {iceCollected} / 3 块远古水冰</p>
            </div>
            <button
              type="button"
              onClick={handleDrillIce}
              disabled={iceCollected >= 3}
              className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 ${
                iceCollected >= 3
                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50 cursor-default'
                  : 'bg-sky-500/35 hover:bg-sky-500/50 text-white border border-sky-400/70'
              }`}
            >
              <Pickaxe className="w-4 h-4" />
              <span>{iceCollected >= 3 ? '✅ 水冰采集完成' : '指挥来奇钻取水冰'}</span>
            </button>
          </div>

          {/* 步骤 2：太阳能熔冰 */}
          <div
            className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 ${
              waterMelted
                ? 'bg-emerald-500/15 border-emerald-400/60'
                : 'bg-slate-900/75 border-amber-400/40'
            }`}
          >
            <div>
              <div className="text-xs font-bold text-amber-300 mb-1">步骤 2 · 太阳能熔冰炉</div>
              <div className="text-3xl my-2 text-center">
                {waterMelted ? '💧💧💧' : iceCollected >= 3 ? '🧊🔥' : '❄️'}
              </div>
              <p className="text-[11px] text-slate-300 text-center">
                炉内温度：{waterMelted ? '+25°C（液态水就绪）' : '-180°C（固态永冻冰）'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleMeltIce}
              disabled={waterMelted}
              className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 ${
                waterMelted
                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50 cursor-default'
                  : 'bg-amber-500/35 hover:bg-amber-500/50 text-white border border-amber-400/70'
              }`}
            >
              <Sun className="w-4 h-4" />
              <span>{waterMelted ? '✅ 已融化成纯净水' : '开启太阳能熔冰炉'}</span>
            </button>
          </div>

          {/* 步骤 3：通电电解拆分水分子 */}
          <div
            className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 ${
              oxygenPercent >= 100
                ? 'bg-emerald-500/20 border-emerald-400'
                : 'bg-slate-900/75 border-teal-400/45'
            }`}
          >
            <div>
              <div className="text-xs font-bold text-emerald-300 mb-1">步骤 3 · 电解拆分 H₂O</div>
              <div className="h-4 rounded-full bg-slate-950 border border-slate-700 overflow-hidden my-3">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-300"
                  style={{ width: `${oxygenPercent}%` }}
                />
              </div>
              <p className="text-[11px] text-emerald-200 text-center font-mono font-bold">
                基地氧气储量：{oxygenPercent}% · 返程氢气：{oxygenPercent}%
              </p>
            </div>
            <button
              type="button"
              onClick={handleElectrolyze}
              disabled={oxygenPercent >= 100}
              className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 ${
                oxygenPercent >= 100
                  ? 'bg-emerald-500/30 text-emerald-100 border border-emerald-300 cursor-default'
                  : 'bg-gradient-to-r from-emerald-500/40 to-cyan-500/40 hover:from-emerald-500/55 hover:to-cyan-500/55 text-white border border-emerald-400/70'
              }`}
            >
              <Zap className="w-4 h-4 text-yellow-300" />
              <span>{oxygenPercent >= 100 ? '✅ 氧气与燃料已满！' : '通电拆水分子 (+20%)'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 底部提示与终极大片触发 */}
      <div className="glass-panel rounded-3xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 border border-emerald-400/40">
        <div className="flex items-center gap-3">
          <img
            src="./assets/expedition/laiki_hero.jpg"
            alt="来奇"
            className="w-12 h-12 rounded-2xl object-cover border-2 border-teal-400/70 shrink-0"
          />
          <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">{tip}</p>
        </div>

        {oxygenPercent >= 100 && (
          <button
            type="button"
            onClick={onComplete}
            className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-xl shadow-orange-500/35 cursor-pointer active:scale-95 shrink-0"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>插上星盘旗帜 · 观看凯旋终幕大片！</span>
          </button>
        )}
      </div>
    </div>
  );
};
