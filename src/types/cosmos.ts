export type GameMode = 'solar' | 'galaxy' | 'defense' | 'mission';

export type GalaxySubView = 'nearby' | 'interior' | 'group' | 'cosmic-web';

export type ScaleMode = 'educational' | 'real-reference';

export type SolarBodyId =
  | 'sun'
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'moon'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'
  | 'pluto'
  | 'voyager1';

export type DeepSpaceBodyId =
  // 邻近恒星与系外宜居带 (nearby)
  | 'proxima_centauri'
  | 'trappist1'
  | 'betelgeuse'
  // 银河系内部奇观 (interior)
  | 'sgr_a'
  | 'pillars'
  | 'pulsar'
  | 'crab_nebula'
  | 'vampire_binary'
  // 本星系群与星系碰撞 (group)
  | 'milky_way'
  | 'andromeda'
  | 'lmc'
  | 'smc'
  | 'm87'
  | 'sombrero'
  // 可观测宇宙大尺度结构 (cosmic-web)
  | 'laniakea'
  | 'cosmic_web';

export type CelestialBodyId = SolarBodyId;

export type AnyCosmicBodyId = SolarBodyId | DeepSpaceBodyId;

/** 科普卡片通用数据结构（同时兼容太阳系天体与深空星系/黑洞/星云/宇宙网） */
export interface EncyclopediaBodyData {
  id: AnyCosmicBodyId;
  name: string;
  englishName: string;
  category: string;
  badgeColor: string;
  externalAudioFile: string;
  stats: {
    diameter: string;
    distanceFromSun: string;
    temperature: string;
    orbitPeriod: string;
    dayLength: string;
    moons: string;
  };
  statLabels?: {
    diameter: string;
    distanceFromSun: string;
    temperature: string;
    orbitPeriod: string;
    dayLength: string;
    moons: string;
  };
  realScaleAnalogy: string;
  tagline: string;
  description: string;
  funFacts: string[];
  voiceScript: string;
  /** 是否支持曲速跃迁进入星系内部 */
  canWarpInside?: boolean;
  /** 星球真实地貌奇观列表（用于立体地标展示） */
  surfaceHighlights?: string[];
}

export interface CelestialBodyData extends EncyclopediaBodyData {
  id: SolarBodyId;
  radius: number;
  orbitRadius: number;
  initialAngle: number;
  orbitInclination: number;
  axialTilt: number;
  rotationSpeed: number;
  orbitColor: string;
  parentId?: SolarBodyId;
  ring?: {
    innerRadius: number;
    outerRadius: number;
    color: string;
    opacity: number;
    tiltOffset?: number;
  };
  hasClouds?: boolean;
  atmosphereColor?: string;
  externalTextureFile?: string;
  externalCloudFile?: string;
  externalBumpFile?: string;
  externalNormalFile?: string;
  externalSpecularFile?: string;
  externalNightFile?: string;
  bumpScale?: number;
}

export interface DeepSpaceBodyData extends EncyclopediaBodyData {
  id: DeepSpaceBodyId;
  subView: GalaxySubView;
  position: [number, number, number];
  focusDistance: number;
}

export interface PhysicsState {
  timeScale: number;
  isPaused: boolean;
  solarMassMultiplier: number;
  scaleMode: ScaleMode;
  slingshotMode: boolean;
  slingshotPower: number;
  showOrbits: boolean;
  showLabels: boolean;
  showLandmarks: boolean;
  marsDustStorm: boolean;
  venusRadarView: boolean;
  solarFlareActive: boolean;
  resetCounter: number;
}

export interface GalaxyState {
  subView: GalaxySubView;
  collisionActive: boolean;
  collisionPaused: boolean;
  collisionProgress: number; // 0 ~ 1（代表 0 ~ 65 亿年演化）
  rogueBlackHoleActive: boolean;
  infraredMode: boolean; // 韦布红外线透视（穿透创生之柱露出新生小恒星）
  supernovaTrigger: number; // 点击触发蟹状星云超新星爆发动画
  telescopeFov: number; // 星系内部第一视角望远镜变焦 (18° ~ 68°)
  showLabels: boolean;
  resetCounter: number;
}

export interface CosmicToast {
  id: number;
  type: 'info' | 'warning' | 'danger' | 'impact';
  title: string;
  message: string;
}

export interface SlingshotTriggerPayload {
  id: number;
  targetBodyId?: CelestialBodyId | null;
}

export type MissionKind = 'find' | 'quiz';

export interface MissionItem {
  id: number;
  title: string;
  kind: MissionKind;
  scope: 'solar' | 'galaxy-nearby' | 'galaxy-interior' | 'galaxy-group' | 'galaxy-web';
  prompt: string;
  hint: string;
  targetBodyId?: AnyCosmicBodyId;
  options?: string[];
  correctOptionIndex?: number;
  rewardFact: string;
  stars: number;
}

export interface AchievementBadge {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  iconKey: 'solar' | 'gravity' | 'warp' | 'blackhole' | 'collision' | 'commander';
  gradient: string;
  externalBadgeFile: string;
}

export interface AstronautProgress {
  completedMissionIds: number[];
  unlockedBadgeIds: string[];
  visitedBodies: AnyCosmicBodyId[];
  defenseHighScore: number;
  defenseTotalDefeated: number;
  stats: {
    gravityExperimented: boolean;
    cometLaunched: boolean;
    warpedIntoGalaxy: boolean;
    collisionWatched: boolean;
    rogueHoleSpawned: boolean;
  };
}

export type VocabCategory = 'space' | 'grade2' | 'custom';

export interface VocabWord {
  id: string;
  word: string;
  meaning: string;
  category: VocabCategory;
  emoji: string;
  example?: string;
  exampleCn?: string;
  audioFile?: string; // 预生成的美式 MP3，位于 public/assets/audio/en/
  isCustom?: boolean;
}

export type DefenseQuizMode = 'listen_cn_to_en' | 'en_to_cn' | 'phonics_fill';
export type DefenseSpeed = 'slow' | 'normal' | 'fast';
export type DefensePlanet = 'earth' | 'mars';

export interface LaikiMessage {
  id: number;
  mood: 'excited' | 'wow' | 'tip' | 'cheer';
  title: string;
  text: string;
}
