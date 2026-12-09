export type GameMode = 'solar' | 'galaxy' | 'mission' | 'expedition';

export type GalaxySubView = 'group' | 'interior';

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
  | 'neptune';

export type DeepSpaceBodyId =
  | 'milky_way'
  | 'andromeda'
  | 'lmc'
  | 'smc'
  | 'm87'
  | 'sgr_a'
  | 'pillars'
  | 'pulsar';

export type CelestialBodyId = SolarBodyId;

export type AnyCosmicBodyId = SolarBodyId | DeepSpaceBodyId;

/** 科普卡片通用数据结构（同时兼容太阳系天体与深空星系/黑洞/星云） */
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
  /** 自定义统计标签名（深空天体展示“星系跨度/距地球/核心现象”等更贴切） */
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
}

export interface CelestialBodyData extends EncyclopediaBodyData {
  id: SolarBodyId;
  /** 教学观赏尺度下的视觉半径（Three.js 单位） */
  radius: number;
  /** 教学观赏尺度下的轨道半径（太阳为 0，月球为相对地球的距离） */
  orbitRadius: number;
  /** 初始轨道相位角（弧度） */
  initialAngle: number;
  /** 轨道倾角（弧度） */
  orbitInclination: number;
  /** 自转轴倾角（弧度） */
  axialTilt: number;
  /** 自转速度（弧度/秒） */
  rotationSpeed: number;
  /** 轨道颜色 */
  orbitColor: string;
  /** 是否绕另一颗星球运行（例如月球绕地球） */
  parentId?: SolarBodyId;
  /** 是否有行星光环 */
  ring?: {
    innerRadius: number;
    outerRadius: number;
    color: string;
    opacity: number;
    tiltOffset?: number;
  };
  /** 是否有地球大气云层 */
  hasClouds?: boolean;
  /** 是否有大气散射光晕 */
  atmosphereColor?: string;
  /** 外部可选高清贴图文件名（位于 public/assets/textures/） */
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
  resetCounter: number;
}

export interface GalaxyState {
  subView: GalaxySubView;
  collisionActive: boolean;
  collisionPaused: boolean;
  collisionProgress: number; // 0 ~ 1（代表 0 ~ 65 亿年演化）
  rogueBlackHoleActive: boolean;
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
  scope: 'solar' | 'galaxy-group' | 'galaxy-interior';
  prompt: string;
  hint: string;
  /** 寻星任务目标天体 ID */
  targetBodyId?: AnyCosmicBodyId;
  /** 选择题选项与正确答案索引 */
  options?: string[];
  correctOptionIndex?: number;
  /** 答对后的科普奖励彩蛋 */
  rewardFact: string;
  /** 解锁积分 */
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
  stats: {
    gravityExperimented: boolean;
    cometLaunched: boolean;
    warpedIntoGalaxy: boolean;
    collisionWatched: boolean;
    rogueHoleSpawned: boolean;
  };
}
