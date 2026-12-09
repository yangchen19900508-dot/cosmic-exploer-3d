export type ExpeditionStageId =
  | 'briefing'
  | 'stage1_cargo'
  | 'stage2_chem_vacuum'
  | 'cg1_launch'
  | 'stage3_lander'
  | 'cg2_moonwalk'
  | 'stage4_electrolysis'
  | 'cg3_victory'
  | 'debrief';

export interface CargoEquipment {
  id: string;
  name: string;
  weight: number;
  icon: string;
  required: boolean;
  reason: string;
  category: 'core' | 'science' | 'fun';
}

export const EP1_CONSTANTS = {
  MAX_PAYLOAD_KG: 1000,
  TRIP_DAYS: 6,
  WATER_PER_DAY: 15,
  FOOD_PER_DAY: 10,
  OXYGEN_PER_DAY: 15,
  // 6 * (15 + 10 + 15) = 240 kg 生存补给
  REQUIRED_WATER_KG: 90,
  REQUIRED_FOOD_KG: 60,
  REQUIRED_OXYGEN_KG: 90,
};

export const EP1_EQUIPMENT: CargoEquipment[] = [
  {
    id: 'lunar_rover',
    name: '星际月球车',
    weight: 420,
    icon: '🚙',
    required: true,
    reason: '前往月球南极阴影坑必备交通工具',
    category: 'core',
  },
  {
    id: 'ice_drill',
    name: '南极水冰钻探机',
    weight: 220,
    icon: '⛏️',
    required: true,
    reason: '钻取地下永冻水冰的核心任务设备',
    category: 'core',
  },
  {
    id: 'thermal_control',
    name: '温控维生仪',
    weight: 100,
    icon: '🌡️',
    required: true,
    reason: '抵御月球白天 +127°C / 夜晚 -173°C 剧烈温差',
    category: 'core',
  },
  {
    id: 'extra_battery',
    name: '超重备用大电池',
    weight: 180,
    icon: '🔋',
    required: false,
    reason: '备用电源（可选，但非常重，容易导致超重！）',
    category: 'science',
  },
  {
    id: 'snack_box',
    name: '豪华太空冰淇淋箱',
    weight: 140,
    icon: '🍦',
    required: false,
    reason: '来奇流口水想带，但会挤占宝贵载重哦',
    category: 'fun',
  },
];

export interface CutsceneConfig {
  id: 'cg1' | 'cg2' | 'cg3';
  title: string;
  subtitle: string;
  videoFile: string;
  fallbackImage: string;
  narrationAudio: string;
  youyouOptionalAudio: string;
  caption: string;
  speaker: '指挥官' | '来奇';
}

export const EP1_CUTSCENES: Record<'cg1' | 'cg2' | 'cg3', CutsceneConfig> = {
  cg1: {
    id: 'cg1',
    title: '🎬 第一幕 · 倒计时点火升空',
    subtitle: '星际探索号冲出地球大气层，奔向 38 万千米外的月球！',
    videoFile: './assets/videos/ep1_cg1_launch.mp4',
    fallbackImage: './assets/expedition/ep1_cg1_keyframe.jpg',
    narrationAudio: 'ep1/ep1_cg1_narration.mp3',
    youyouOptionalAudio: 'ep1/youyou_launch.mp3',
    caption: '“烈焰腾空！呦呦舰长拉下发射推杆，星际探索号冲破地球大气层，向月球全速进发！”',
    speaker: '指挥官',
  },
  cg2: {
    id: 'cg2',
    title: '🎬 第二幕 · 踏足静海 · 地球升起',
    subtitle: '呦呦与来奇在 1/6 轻重力下迈出月球第一步！',
    videoFile: './assets/videos/ep1_cg2_moonwalk.mp4',
    fallbackImage: './assets/expedition/ep1_cg2_keyframe.jpg',
    narrationAudio: 'ep1/ep1_cg2_narration.mp3',
    youyouOptionalAudio: 'ep1/youyou_wow.mp3',
    caption: '“舱门缓缓开启，呦呦与来奇迈出月球第一步。漆黑深空之中，蔚蓝的地球家园正静静升起！”',
    speaker: '指挥官',
  },
  cg3: {
    id: 'cg3',
    title: '🎬 终幕 · 南极基地星盘插旗凯旋',
    subtitle: '水冰制氧灯塔点亮，呦呦舰长圆满完成登月首航！',
    videoFile: './assets/videos/ep1_cg3_victory.mp4',
    fallbackImage: './assets/expedition/ep1_cg3_keyframe.jpg',
    narrationAudio: 'ep1/ep1_cg3_narration.mp3',
    youyouOptionalAudio: 'ep1/youyou_win.mp3',
    caption: '“汪呜！星盘旗帜稳稳插上月球南极啦！呦呦舰长，你用数学、物理和化学的力量征服了第一颗星球！”',
    speaker: '来奇',
  },
};

export const EP1_DEBRIEF_CARDS = [
  {
    subject: '📐 数学工程',
    color: 'text-sky-300 border-sky-400/40 bg-sky-500/15',
    title: '乘法预算与载重配平',
    summary: '精准算出 6 天往返所需的 240 kg 生存补给（水90 + 食物60 + 氧气90），并在 1,000 kg 运载红线内配齐月球车、钻探机与温控仪！',
  },
  {
    subject: '🧪 航天化学',
    color: 'text-emerald-300 border-emerald-400/40 bg-emerald-500/15',
    title: '水的“拼积木”与“拆积木”',
    summary: '2 份液氢 + 1 份液氧点火能推动巨型火箭并生成纯净水；在月球通电电解水冰，又能把水拆回救命氧气和返程氢气燃料！',
  },
  {
    subject: '⚡ 物理力学',
    color: 'text-amber-300 border-amber-400/40 bg-amber-500/15',
    title: '真空无阻力、反作用力与 1/6g 重力',
    summary: '明白了月球没有空气、降落伞兜不住风；亲手运用反作用力点喷反推火箭，在 1/6 轻重力下把飞船稳稳停进南极靶心！',
  },
  {
    subject: '🔭 航天天文',
    color: 'text-purple-300 border-purple-400/40 bg-purple-500/15',
    title: '月球极昼夜温差与南极水冰',
    summary: '了解月球昼夜温差超过 300°C 需要温控仪保护，并探索了月球南极永久阴影坑亿年不化的珍贵水冰宝藏！',
  },
];
