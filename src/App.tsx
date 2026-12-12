import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnyCosmicBodyId,
  AstronautProgress,
  CelestialBodyId,
  CosmicToast,
  DeepSpaceBodyId,
  EncyclopediaBodyData,
  GalaxyState,
  GalaxySubView,
  GameMode,
  LaikiMessage,
  MissionItem,
  PhysicsState,
  SlingshotTriggerPayload,
  SolarBodyId,
} from './types/cosmos';
import { SOLAR_BODY_MAP } from './data/solarSystemData';
import { DEEP_SPACE_MAP } from './data/deepSpaceData';
import { ACHIEVEMENT_BADGES, ASTRONAUT_MISSIONS } from './data/missionsData';
import { audioEngine } from './utils/audioEngine';
import { speechEngine } from './utils/speechEngine';
import { CosmosCanvas } from './components/canvas/CosmosCanvas';
import { DefenseBattleSignal } from './components/canvas/DefenseBattleScene3D';
import { SceneScope } from './components/canvas/CameraController';
import { StartOverlay } from './components/StartOverlay';
import { TopNavBar } from './components/TopNavBar';
import { PhysicsControlPanel } from './components/PhysicsControlPanel';
import { GalaxyControlPanel } from './components/GalaxyControlPanel';
import { MissionCenterPanel } from './components/MissionCenterPanel';
import { EncyclopediaCard } from './components/EncyclopediaCard';
import { QuickPlanetDock } from './components/QuickPlanetDock';
import { RealScaleBanner } from './components/RealScaleBanner';
import { WarpTransitionOverlay } from './components/WarpTransitionOverlay';
import { FireworksOverlay } from './components/FireworksOverlay';
import { PlanetaryDefenseMode } from './components/PlanetaryDefenseMode';
import { VocabManagerModal } from './components/VocabManagerModal';
import { LaikiCopilotWidget } from './components/LaikiCopilotWidget';
import { CosmicScaleRuler } from './components/CosmicScaleRuler';

const STORAGE_KEY = 'cosmic_explorer_3d_progress_v2';

const INITIAL_PHYSICS: PhysicsState = {
  timeScale: 1.0,
  isPaused: false,
  solarMassMultiplier: 1.0,
  scaleMode: 'educational',
  slingshotMode: false,
  slingshotPower: 2.5,
  showOrbits: true,
  showLabels: true,
  showLandmarks: true,
  marsDustStorm: false,
  venusRadarView: false,
  solarFlareActive: false,
  resetCounter: 0,
};

const INITIAL_GALAXY: GalaxyState = {
  subView: 'interior',
  collisionActive: false,
  collisionPaused: false,
  collisionProgress: 0,
  rogueBlackHoleActive: false,
  infraredMode: false,
  supernovaTrigger: 0,
  telescopeFov: 46,
  showLabels: true,
  resetCounter: 0,
};

const INITIAL_PROGRESS: AstronautProgress = {
  completedMissionIds: [],
  unlockedBadgeIds: [],
  visitedBodies: [],
  defenseHighScore: 0,
  defenseTotalDefeated: 0,
  stats: {
    gravityExperimented: false,
    cometLaunched: false,
    warpedIntoGalaxy: false,
    collisionWatched: false,
    rogueHoleSpawned: false,
  },
};

const LAIKI_FUN_TIPS: { title: string; text: string }[] = [
  {
    title: '火星火山小秘密',
    text: '点一下火星并拉近镜头，你能直接看到立体凸起的奥林帕斯山！再点左侧“火星沙尘暴”，整颗火星都会卷起红色风沙哦！',
  },
  {
    title: '透视创生之柱！',
    text: '去“宏大宇宙 → 银河内部奇观”，打开“韦布红外线透视”，创生之柱厚厚的尘埃会变透明，几十颗躲在里面的新生小红星就现身啦！',
  },
  {
    title: '金星熔岩透视眼',
    text: '在太阳系里选中金星，打开“金星雷达剥云”，就能像太空雷达一样剥开毒硫酸云，看见底下 465°C 的活火山熔岩平原！',
  },
  {
    title: '找到地球的极光',
    text: '打开左侧“太阳风暴极光”，看太阳喷出金色风暴波扫向地球，地球南北极的绿色极光幕帘会瞬间亮起来！',
  },
  {
    title: '930 亿光年宇宙网',
    text: '点右侧“宇宙尺度”最底下的“宇宙网”，能一口气飞到 930 亿光年外，看看两万亿座星系织成的宇宙神经网络！',
  },
  {
    title: '英语护星大挑战',
    text: '去顶部“英语防御”模式，听地道美式发音快选单词发射激光炮！爸爸妈妈还能在“管理词库”里随时添加或删除佳音课本单词！',
  },
];

function loadSavedProgress(): AstronautProgress {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) || localStorage.getItem('cosmic_explorer_3d_progress_v1');
    if (!raw) return INITIAL_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<AstronautProgress>;
    return {
      completedMissionIds: Array.isArray(parsed.completedMissionIds)
        ? parsed.completedMissionIds
        : [],
      unlockedBadgeIds: Array.isArray(parsed.unlockedBadgeIds) ? parsed.unlockedBadgeIds : [],
      visitedBodies: Array.isArray(parsed.visitedBodies) ? parsed.visitedBodies : [],
      defenseHighScore: typeof parsed.defenseHighScore === 'number' ? parsed.defenseHighScore : 0,
      defenseTotalDefeated:
        typeof parsed.defenseTotalDefeated === 'number' ? parsed.defenseTotalDefeated : 0,
      stats: {
        ...INITIAL_PROGRESS.stats,
        ...(parsed.stats || {}),
      },
    };
  } catch {
    return INITIAL_PROGRESS;
  }
}

function evaluateBadges(prog: AstronautProgress): string[] {
  const unlocked = new Set(prog.unlockedBadgeIds);

  const solarDoneCount = ASTRONAUT_MISSIONS.filter(
    (m) => m.scope === 'solar' && prog.completedMissionIds.includes(m.id),
  ).length;
  if (solarDoneCount >= 5) unlocked.add('solar_navigator');

  if (prog.stats.gravityExperimented || prog.stats.cometLaunched) {
    unlocked.add('gravity_wizard');
  }
  if (prog.stats.warpedIntoGalaxy) {
    unlocked.add('warp_pioneer');
  }
  if (prog.visitedBodies.includes('sgr_a') || prog.visitedBodies.includes('m87')) {
    unlocked.add('blackhole_gazer');
  }
  if (prog.stats.collisionWatched || prog.stats.rogueHoleSpawned) {
    unlocked.add('cosmic_architect');
  }
  if (prog.completedMissionIds.length >= ASTRONAUT_MISSIONS.length) {
    unlocked.add('chief_explorer');
  }

  return Array.from(unlocked);
}

function subViewToScope(subView: GalaxySubView): SceneScope {
  if (subView === 'nearby') return 'galaxy-nearby';
  if (subView === 'interior') return 'galaxy-interior';
  if (subView === 'group') return 'galaxy-group';
  return 'galaxy-web';
}

export const App: React.FC = () => {
  const [hasStarted, setHasStarted] = useState(false);
  const [mode, setMode] = useState<GameMode>('solar');
  const [physics, setPhysics] = useState<PhysicsState>(INITIAL_PHYSICS);
  const [galaxyState, setGalaxyState] = useState<GalaxyState>(INITIAL_GALAXY);
  const [missionScopeOverride, setMissionScopeOverride] = useState<SceneScope>('solar');

  const [selectedBodyId, setSelectedBodyId] = useState<AnyCosmicBodyId | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [cameraResetSignal, setCameraResetSignal] = useState(0);
  const [quickLaunchTrigger, setQuickLaunchTrigger] = useState<SlingshotTriggerPayload | null>(null);
  const [swallowedCount, setSwallowedCount] = useState(0);
  const [toasts, setToasts] = useState<CosmicToast[]>([]);
  const [vocabModalOpen, setVocabModalOpen] = useState(false);
  const [laikiMsg, setLaikiMsg] = useState<LaikiMessage | null>(null);

  const [warpState, setWarpState] = useState<{
    active: boolean;
    label: string;
    onMidpointAction: () => void;
  } | null>(null);
  const [fireworksKey, setFireworksKey] = useState(0);

  const [progress, setProgress] = useState<AstronautProgress>(() => loadSavedProgress());
  const [activeMissionIndex, setActiveMissionIndex] = useState<number>(() => {
    const saved = loadSavedProgress();
    const firstUndone = ASTRONAUT_MISSIONS.findIndex(
      (m) => !saved.completedMissionIds.includes(m.id),
    );
    return firstUndone === -1 ? 0 : firstUndone;
  });
  const [lastRewardBanner, setLastRewardBanner] = useState<{ title: string; fact: string } | null>(
    null,
  );

  const toastIdRef = useRef(1);
  const launchIdRef = useRef(1);
  const laikiIdRef = useRef(1);
  const laikiTipIdxRef = useRef(0);
  const defenseBattleSignalRef = useRef<DefenseBattleSignal>({
    planet: 'earth',
    isPlaying: false,
    meteorProgress: 0,
    shieldRatio: 1,
    effectType: 'none',
    effectSeq: 0,
  });

  const sceneScope: SceneScope = useMemo(() => {
    if (mode === 'solar') return 'solar';
    if (mode === 'defense') return 'defense';
    if (mode === 'galaxy') return subViewToScope(galaxyState.subView);
    return missionScopeOverride;
  }, [mode, galaxyState.subView, missionScopeOverride]);

  useEffect(() => {
    const unsubSpeech = speechEngine.subscribe((id) => setSpeakingId(id));
    const unsubMute = audioEngine.subscribeMute((muted) => setIsMuted(muted));
    return () => {
      unsubSpeech();
      unsubMute();
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // 忽略私密浏览模式配额限制
    }
  }, [progress]);

  useEffect(() => {
    const preventGesture = (e: Event) => e.preventDefault();
    document.addEventListener('gesturestart', preventGesture, { passive: false });
    document.addEventListener('gesturechange', preventGesture, { passive: false });
    document.addEventListener('gestureend', preventGesture, { passive: false });
    return () => {
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
      document.removeEventListener('gestureend', preventGesture);
    };
  }, []);

  const pushLaiki = useCallback(
    (mood: LaikiMessage['mood'], title: string, text: string) => {
      setLaikiMsg({ id: laikiIdRef.current++, mood, title, text });
    },
    [],
  );

  const pushToast = useCallback(
    (type: CosmicToast['type'], title: string, message: string) => {
      const id = toastIdRef.current++;
      setToasts((prev) => [...prev.slice(-2), { id, type, title, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4800);
    },
    [],
  );

  const updateProgressWithBadges = useCallback(
    (updater: (prev: AstronautProgress) => AstronautProgress) => {
      setProgress((prev) => {
        const nextDraft = updater(prev);
        const nextBadges = evaluateBadges(nextDraft);
        const newlyUnlocked = nextBadges.filter((b) => !prev.unlockedBadgeIds.includes(b));

        if (newlyUnlocked.length > 0) {
          const badgeObj = ACHIEVEMENT_BADGES.find((b) => b.id === newlyUnlocked[0]);
          if (badgeObj) {
            window.setTimeout(() => {
              audioEngine.playVictoryFanfare();
              setFireworksKey((k) => k + 1);
              pushToast(
                'info',
                `🏅 解锁全新勋章：${badgeObj.name}！`,
                `${badgeObj.description}（已自动保存至勋章馆）`,
              );
            }, 350);
          }
        }

        return {
          ...nextDraft,
          unlockedBadgeIds: nextBadges,
        };
      });
    },
    [pushToast],
  );

  const triggerWarpTransition = useCallback(
    (label: string, onMidpointAction: () => void) => {
      audioEngine.playWarp();
      speechEngine.stop();
      setWarpState({ active: true, label, onMidpointAction });
    },
    [],
  );

  const handleForceRefresh = useCallback(async () => {
    audioEngine.playClick();
    speechEngine.stop();
    try {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // 忽略异常
    }
    const url = new URL(window.location.href);
    url.searchParams.set('v', String(Date.now()));
    window.location.replace(url.toString());
  }, []);

  const handleStartJourney = () => {
    audioEngine.unlock();
    speechEngine.unlockIOS();
    audioEngine.playWarp();
    setHasStarted(true);
    pushLaiki(
      'excited',
      '领航小狗来奇报到！',
      '汪呜！宇宙沙盒 2.0 全面升级啦！快去试试火星立体火山沙尘暴、韦布红外透视创生之柱、930 亿光年宇宙网，还有超爽的英语单词行星防御战！',
    );
    speechEngine.speak(
      'welcome',
      '星际探索号，全部系统就绪。欢迎登舰，小小宇航员。点击任意一颗星球，就能听我为你讲述深空里的秘密。',
      'welcome.mp3',
      false,
    );
  };

  const handleTriggerGalaxyWarp = useCallback(
    (targetSubView: GalaxySubView) => {
      const labelMap: Record<GalaxySubView, string> = {
        nearby: '曲速引擎启动 · 飞往 4.24 光年外比邻星与系外宜居带！',
        interior: '曲速满载 · 潜入银河系核心人马座 A* 与创生之柱！',
        group: '超光速拉远 · 俯瞰本星系群与 45 亿年星系大碰撞！',
        'cosmic-web': '终极曲速 · 冲出超星系团，直抵 930 亿光年宇宙网！',
      };

      triggerWarpTransition(labelMap[targetSubView], () => {
        setSelectedBodyId(null);
        setGalaxyState((prev) => ({
          ...prev,
          subView: targetSubView,
          telescopeFov: 46,
        }));
        if (mode === 'mission') {
          setMissionScopeOverride(subViewToScope(targetSubView));
        } else {
          setMode('galaxy');
        }
        if (targetSubView === 'interior') {
          updateProgressWithBadges((prev) => ({
            ...prev,
            stats: { ...prev.stats, warpedIntoGalaxy: true },
          }));
          pushLaiki(
            'wow',
            '已潜入银河核心！',
            '汪呜！试试左侧“开启韦布红外线透视创生之柱”或者“引爆蟹状星云超新星”，画面超级震撼！',
          );
        } else if (targetSubView === 'cosmic-web') {
          pushLaiki(
            'wow',
            '抵达 930 亿光年宇宙边界！',
            '看到羽毛边缘那个蓝色小圆点了吗？那就是拥有几千亿颗恒星的银河系！宇宙大到超乎想象！',
          );
        } else if (targetSubView === 'nearby') {
          pushLaiki(
            'excited',
            '造访太阳系邻居！',
            '这里有真实的三体“比邻星三星”、藏着三颗宜居行星的 TRAPPIST-1，还有比太阳宽 760 倍的沸腾参宿四！',
          );
        }
      });
    },
    [mode, triggerWarpTransition, updateProgressWithBadges, pushLaiki],
  );

  const handleJumpScope = useCallback(
    (targetScope: SceneScope) => {
      if (targetScope === 'solar') {
        triggerWarpTransition('曲速返航 · 正在回到太阳系家园…', () => {
          setSelectedBodyId(null);
          setMode('solar');
        });
        return;
      }
      if (targetScope === 'galaxy-nearby') handleTriggerGalaxyWarp('nearby');
      else if (targetScope === 'galaxy-interior') handleTriggerGalaxyWarp('interior');
      else if (targetScope === 'galaxy-group') handleTriggerGalaxyWarp('group');
      else if (targetScope === 'galaxy-web') handleTriggerGalaxyWarp('cosmic-web');
    },
    [triggerWarpTransition, handleTriggerGalaxyWarp],
  );

  const handleModeChange = (nextMode: GameMode) => {
    if (nextMode === mode) return;
    audioEngine.playClick();
    speechEngine.stop();
    setSelectedBodyId(null);
    setLastRewardBanner(null);

    if (nextMode === 'mission') {
      const targetMission = ASTRONAUT_MISSIONS[activeMissionIndex] || ASTRONAUT_MISSIONS[0];
      setMissionScopeOverride(targetMission.scope);
      setMode('mission');
      return;
    }

    if (nextMode === 'defense') {
      setMode('defense');
      setSelectedBodyId(null);
      pushLaiki(
        'excited',
        '三联轨道炮台已上线！',
        '汪呜！看地球旁边的三座轨道激光炮！快选英语单词迎击燃烧大陨石，点右上角还能随时增删佳音单词！',
      );
      return;
    }

    if (nextMode === 'galaxy' && (mode === 'solar' || mode === 'defense')) {
      handleTriggerGalaxyWarp(galaxyState.subView);
      return;
    }

    setMode(nextMode);
  };

  const handleUpdatePhysics = useCallback(
    (partial: Partial<PhysicsState>) => {
      setPhysics((prev) => {
        if (partial.slingshotMode !== undefined && partial.slingshotMode !== prev.slingshotMode) {
          audioEngine.playClick();
        }
        return { ...prev, ...partial };
      });
      if (partial.marsDustStorm) {
        setSelectedBodyId('mars');
        pushLaiki(
          'wow',
          '火星全球沙尘暴来袭！',
          '火星大气稀薄但尘埃极细，风一吹就能卷起席卷整颗星球的橘红沙尘暴！放大还能看见立体奥林帕斯山火山锥哦！',
        );
      }
      if (partial.venusRadarView) {
        setSelectedBodyId('venus');
        pushLaiki(
          'wow',
          '金星雷达剥云透视！',
          '太空雷达穿透了金星厚厚的硫酸云，露出了底下 465°C 的炽红熔岩平原与活火山！',
        );
      }
      if (partial.solarFlareActive) {
        setSelectedBodyId('earth');
        pushLaiki(
          'excited',
          '太阳风暴点亮地球极光！',
          '太阳喷出高能日冕风暴扫过太空，被地球磁场引向南北两极，瞬间点亮了绚丽的绿色极光幕帘！',
        );
      }
      if (
        partial.solarMassMultiplier !== undefined &&
        Math.abs(partial.solarMassMultiplier - 1.0) > 0.35
      ) {
        updateProgressWithBadges((prev) =>
          prev.stats.gravityExperimented
            ? prev
            : { ...prev, stats: { ...prev.stats, gravityExperimented: true } },
        );
      }
    },
    [updateProgressWithBadges, pushLaiki],
  );

  const handleResetSolarSystem = useCallback(() => {
    audioEngine.playChime();
    speechEngine.stop();
    setPhysics((prev) => ({
      ...INITIAL_PHYSICS,
      scaleMode: prev.scaleMode,
      showOrbits: prev.showOrbits,
      showLabels: prev.showLabels,
      showLandmarks: prev.showLandmarks,
      resetCounter: prev.resetCounter + 1,
    }));
    setSelectedBodyId(null);
    setCameraResetSignal((n) => n + 1);
    pushToast('info', '✨ 太阳系已恢复原状', '太阳质量已重置为 1.0x，所有行星全部回到稳定轨道！');
  }, [pushToast]);

  const completeMission = useCallback(
    (mission: MissionItem) => {
      audioEngine.playVictoryFanfare();
      setFireworksKey((k) => k + 1);
      setLastRewardBanner({
        title: `🎉 恭喜通过第 ${mission.id} 关：${mission.title}！`,
        fact: mission.rewardFact,
      });

      updateProgressWithBadges((prev) => {
        if (prev.completedMissionIds.includes(mission.id)) return prev;
        return {
          ...prev,
          completedMissionIds: [...prev.completedMissionIds, mission.id],
        };
      });
    },
    [updateProgressWithBadges],
  );

  const handleSelectBody = useCallback(
    (id: AnyCosmicBodyId) => {
      if (mode === 'defense') return;
      audioEngine.playSelectPlanet();
      speechEngine.stop();
      setSelectedBodyId(id);

      setPhysics((prev) => (prev.slingshotMode ? { ...prev, slingshotMode: false } : prev));

      updateProgressWithBadges((prev) =>
        prev.visitedBodies.includes(id)
          ? prev
          : { ...prev, visitedBodies: [...prev.visitedBodies, id] },
      );

      if (id === 'jupiter') {
        pushLaiki(
          'tip',
          '木星卫星有活火山！',
          '把镜头拉近木星旁边转圈的 4 颗卫星：最内侧的木卫一正喷着橘红硫磺火山，木卫二冰壳正喷着冰水喷泉！',
        );
      } else if (id === 'saturn') {
        pushLaiki(
          'wow',
          '凑近看土星的碎冰环！',
          '土星环不是实心盘子，而是成千上万块高速飞舞的碎冰块！抬头看土星北极，还有神秘的正六边形风暴哦！',
        );
      } else if (id === 'voyager1') {
        pushLaiki(
          'excited',
          '发现旅行者 1 号！',
          '机身侧面闪闪发光的金色圆盘就是“地球黄金唱片”，带着全人类的问候和音乐飞向银河深空！',
        );
      }

      if (mode === 'mission') {
        const currentMission = ASTRONAUT_MISSIONS[activeMissionIndex];
        if (
          currentMission &&
          currentMission.kind === 'find' &&
          !progress.completedMissionIds.includes(currentMission.id)
        ) {
          if (currentMission.targetBodyId === id) {
            completeMission(currentMission);
          } else {
            const clickedName =
              id in SOLAR_BODY_MAP
                ? SOLAR_BODY_MAP[id as SolarBodyId].name
                : DEEP_SPACE_MAP[id as DeepSpaceBodyId]?.name || id;
            pushToast(
              'warning',
              `🔍 这是「${clickedName}」哦，再找找看！`,
              `小提示：${currentMission.hint}`,
            );
          }
        }
      }
    },
    [
      mode,
      activeMissionIndex,
      progress.completedMissionIds,
      completeMission,
      pushToast,
      updateProgressWithBadges,
      pushLaiki,
    ],
  );

  const handleAnswerQuiz = useCallback(
    (mission: MissionItem, optionIdx: number) => {
      if (optionIdx === mission.correctOptionIndex) {
        completeMission(mission);
      } else {
        audioEngine.playClick();
        pushToast('warning', '再想想看，小宇航员！', `小提示：${mission.hint}`);
      }
    },
    [completeMission, pushToast],
  );

  const handleJumpToMissionScope = useCallback(
    (targetScope: MissionItem['scope']) => {
      setSelectedBodyId(null);
      if (targetScope === 'galaxy-interior' && sceneScope !== 'galaxy-interior') {
        handleTriggerGalaxyWarp('interior');
        return;
      }
      if (targetScope === 'galaxy-group' && sceneScope === 'galaxy-interior') {
        handleTriggerGalaxyWarp('group');
        return;
      }
      audioEngine.playWarp();
      setMissionScopeOverride(targetScope);
      if (targetScope === 'galaxy-group') {
        setGalaxyState((prev) => ({ ...prev, subView: 'group' }));
      }
    },
    [sceneScope, handleTriggerGalaxyWarp],
  );

  const handleSelectMissionIndex = useCallback(
    (idx: number) => {
      audioEngine.playClick();
      setActiveMissionIndex(idx);
      setLastRewardBanner(null);
      setSelectedBodyId(null);
      const nextMission = ASTRONAUT_MISSIONS[idx];
      if (nextMission && nextMission.scope !== sceneScope) {
        if (nextMission.scope === 'galaxy-interior') {
          handleTriggerGalaxyWarp('interior');
        } else {
          setMissionScopeOverride(nextMission.scope);
        }
      }
    },
    [sceneScope, handleTriggerGalaxyWarp],
  );

  const handleResetProgress = useCallback(() => {
    audioEngine.playClick();
    setProgress(INITIAL_PROGRESS);
    setActiveMissionIndex(0);
    setLastRewardBanner(null);
    pushToast('info', '🔄 闯关记录已重置', '所有 15 关挑战与勋章已重新准备就绪！');
  }, [pushToast]);

  const handleClearSelection = useCallback(() => {
    if (mode === 'defense') return;
    speechEngine.stop();
    setSelectedBodyId(null);
  }, [mode]);

  const handleResetCamera = useCallback(() => {
    audioEngine.playClick();
    speechEngine.stop();
    setSelectedBodyId(null);
    setCameraResetSignal((n) => n + 1);
  }, []);

  const handleToggleMute = useCallback(() => {
    audioEngine.toggleMute();
  }, []);

  const handleQuickLaunchComet = useCallback(
    (targetId?: CelestialBodyId | null) => {
      setQuickLaunchTrigger({
        id: launchIdRef.current++,
        targetBodyId: targetId ?? null,
      });
      updateProgressWithBadges((prev) =>
        prev.stats.cometLaunched
          ? prev
          : { ...prev, stats: { ...prev.stats, cometLaunched: true } },
      );
    },
    [updateProgressWithBadges],
  );

  const handleStartCollision = useCallback(() => {
    audioEngine.playClick();
    setGalaxyState((prev) => {
      if (prev.collisionProgress >= 0.99) {
        return {
          ...prev,
          collisionActive: true,
          collisionPaused: false,
          collisionProgress: 0,
        };
      }
      if (!prev.collisionActive) {
        return { ...prev, collisionActive: true, collisionPaused: false };
      }
      return { ...prev, collisionPaused: !prev.collisionPaused };
    });
    updateProgressWithBadges((prev) =>
      prev.stats.collisionWatched
        ? prev
        : { ...prev, stats: { ...prev.stats, collisionWatched: true } },
    );
  }, [updateProgressWithBadges]);

  const handleToggleRogueBlackHole = useCallback(() => {
    audioEngine.playWarp();
    setGalaxyState((prev) => ({
      ...prev,
      rogueBlackHoleActive: !prev.rogueBlackHoleActive,
    }));
    updateProgressWithBadges((prev) =>
      prev.stats.rogueHoleSpawned
        ? prev
        : { ...prev, stats: { ...prev.stats, rogueHoleSpawned: true } },
    );
  }, [updateProgressWithBadges]);

  const handleTriggerSupernova = useCallback(() => {
    audioEngine.playImpactExplosion(1.0);
    setSelectedBodyId('crab_nebula');
    setGalaxyState((prev) => ({
      ...prev,
      supernovaTrigger: prev.supernovaTrigger + 1,
    }));
    pushLaiki(
      'excited',
      '💥 超新星大爆发！',
      '轰隆！一颗超大恒星燃料耗尽猛烈炸开，炽白冲击波把铁和黄金洒向整片银河，中心留下一颗狂转的中子星！',
    );
  }, [pushLaiki]);

  const handleResetGalaxy = useCallback(() => {
    audioEngine.playChime();
    setGalaxyState((prev) => ({
      ...INITIAL_GALAXY,
      subView: prev.subView,
      showLabels: prev.showLabels,
      resetCounter: prev.resetCounter + 1,
    }));
    setSelectedBodyId(null);
    setCameraResetSignal((n) => n + 1);
    pushToast('info', '✨ 本星系群已重置', '银河系与仙女座已回到 254 万光年初始位置！');
  }, [pushToast]);

  const handleDefenseFinish = useCallback((roundScore: number, defeatedCount: number) => {
    setProgress((prev) => ({
      ...prev,
      defenseHighScore: Math.max(prev.defenseHighScore || 0, roundScore),
      defenseTotalDefeated: (prev.defenseTotalDefeated || 0) + defeatedCount,
    }));
  }, []);

  const selectedBody: EncyclopediaBodyData | null = useMemo(() => {
    if (!selectedBodyId || mode === 'defense') return null;
    if (selectedBodyId in SOLAR_BODY_MAP) {
      return SOLAR_BODY_MAP[selectedBodyId as SolarBodyId];
    }
    if (selectedBodyId in DEEP_SPACE_MAP) {
      return DEEP_SPACE_MAP[selectedBodyId as DeepSpaceBodyId];
    }
    return null;
  }, [selectedBodyId, mode]);

  const isSelectedSolar = Boolean(selectedBodyId && selectedBodyId in SOLAR_BODY_MAP);

  return (
    <div className="relative w-full h-full overflow-hidden bg-space-950 select-none">
      {/* 3D 宇宙主画布（全程 60fps 实时渲染，英语防御模式下直接切换至 3D 地球/火星护盾与陨石拦截战场！） */}
      <CosmosCanvas
        sceneScope={sceneScope}
        physics={physics}
        galaxyState={galaxyState}
        defenseBattleSignalRef={defenseBattleSignalRef}
        selectedBodyId={selectedBodyId}
        onSelectBody={handleSelectBody}
        onClearSelection={handleClearSelection}
        cameraResetSignal={cameraResetSignal}
        quickLaunchTrigger={quickLaunchTrigger}
        onCosmicAlert={pushToast}
        onSwallowedCountChange={setSwallowedCount}
        onCollisionProgressSync={(p) =>
          setGalaxyState((prev) => ({ ...prev, collisionProgress: p }))
        }
      />

      {/* 顶部四大模式切换栏 + 全景重置 + 强刷最新 + 全局静音 */}
      {hasStarted && (
        <TopNavBar
          mode={mode}
          onModeChange={handleModeChange}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          onResetCamera={handleResetCamera}
          onForceRefresh={handleForceRefresh}
          hasSelection={selectedBodyId !== null}
          completedMissionsCount={progress.completedMissionIds.length}
          totalMissionsCount={ASTRONAUT_MISSIONS.length}
        />
      )}

      {/* 太阳系真实距离参考提示横幅 */}
      {hasStarted && mode === 'solar' && physics.scaleMode === 'real-reference' && (
        <RealScaleBanner />
      )}

      {/* 左侧控制台：太阳系 / 宏大宇宙 / 闯关 */}
      {hasStarted && mode === 'solar' && (
        <PhysicsControlPanel
          physics={physics}
          swallowedCount={swallowedCount}
          onUpdatePhysics={handleUpdatePhysics}
          onResetSolarSystem={handleResetSolarSystem}
          onQuickLaunchComet={() =>
            handleQuickLaunchComet(isSelectedSolar ? (selectedBodyId as CelestialBodyId) : null)
          }
        />
      )}

      {hasStarted && mode === 'galaxy' && (
        <GalaxyControlPanel
          galaxyState={galaxyState}
          onUpdateGalaxy={(partial) => {
            setGalaxyState((prev) => ({ ...prev, ...partial }));
            if (partial.infraredMode === true) {
              pushLaiki(
                'wow',
                '🔭 韦布红外线透视开启！',
                '哇！红外线穿透了创生之柱厚重的尘埃云，里面躲藏的几十颗刚诞生的闪耀小红星全都露出来了！',
              );
            }
          }}
          onStartCollision={handleStartCollision}
          onToggleRogueBlackHole={handleToggleRogueBlackHole}
          onResetGalaxy={handleResetGalaxy}
          onTriggerWarp={handleTriggerGalaxyWarp}
          onSelectDeepBody={(id) => handleSelectBody(id)}
          onTriggerSupernova={handleTriggerSupernova}
        />
      )}

      {hasStarted && mode === 'mission' && (
        <MissionCenterPanel
          progress={progress}
          activeMissionIndex={activeMissionIndex}
          currentSceneScope={sceneScope === 'defense' ? 'solar' : sceneScope}
          lastRewardBanner={lastRewardBanner}
          onSelectMissionIndex={handleSelectMissionIndex}
          onAnswerQuiz={handleAnswerQuiz}
          onJumpToMissionScope={handleJumpToMissionScope}
          onResetProgress={handleResetProgress}
        />
      )}

      {/* 全新：🛡️ 3D 实景行星防御 · 英语单词快选模式 */}
      {hasStarted && mode === 'defense' && (
        <PlanetaryDefenseMode
          highScore={progress.defenseHighScore || 0}
          battleSignalRef={defenseBattleSignalRef}
          onFinishRound={handleDefenseFinish}
          onCelebrationBurst={() => setFireworksKey((k) => k + 1)}
          onLaikiSpeak={pushLaiki}
          onOpenVocabManager={() => setVocabModalOpen(true)}
        />
      )}

      {/* 右侧 5 级宏大宇宙尺度标尺（打开百科或防御模式时自动隐让） */}
      {hasStarted && (
        <CosmicScaleRuler
          sceneScope={sceneScope}
          hidden={Boolean(selectedBody) || mode === 'defense'}
          onJumpScope={handleJumpScope}
        />
      )}

      {/* 右侧儿童友好科普百科卡片 + 太空播报员真人语音 */}
      {hasStarted && selectedBody && (
        <EncyclopediaCard
          body={selectedBody}
          scaleMode={physics.scaleMode}
          isSolarBody={isSelectedSolar}
          isSpeaking={speakingId === selectedBody.id}
          isMuted={isMuted}
          onSpeak={() =>
            speechEngine.speak(
              selectedBody.id,
              selectedBody.voiceScript,
              selectedBody.externalAudioFile,
            )
          }
          onClose={handleClearSelection}
          onLaunchCometAtBody={
            isSelectedSolar
              ? () => handleQuickLaunchComet(selectedBody.id as CelestialBodyId)
              : undefined
          }
          onWarpInside={
            selectedBody.canWarpInside ? () => handleTriggerGalaxyWarp('interior') : undefined
          }
        />
      )}

      {/* 底部快捷天体选择栏 */}
      {hasStarted && mode !== 'defense' && (
        <QuickPlanetDock
          sceneScope={sceneScope}
          selectedBodyId={selectedBodyId}
          onSelectBody={handleSelectBody}
        />
      )}

      {/* AI 太空小狗「来奇」领航助手（防御开火时自动避让底部按钮） */}
      {hasStarted && mode !== 'defense' && (
        <LaikiCopilotWidget
          message={laikiMsg}
          hasRightPanelOpen={Boolean(selectedBody)}
          onQuickTipClick={() => {
            const tip = LAIKI_FUN_TIPS[laikiTipIdxRef.current % LAIKI_FUN_TIPS.length];
            laikiTipIdxRef.current++;
            pushLaiki('tip', tip.title, tip.text);
          }}
        />
      )}

      {/* 英语单词库管理弹窗（添加/批量导入/删除/试听） */}
      <VocabManagerModal isOpen={vocabModalOpen} onClose={() => setVocabModalOpen(false)} />

      {/* 顶部实时物理/科普事件 Toast */}
      {hasStarted && toasts.length > 0 && (
        <div className="fixed top-[calc(var(--hud-top)+52px)] left-1/2 -translate-x-1/2 z-40 flex flex-col gap-2 w-[90vw] max-w-md pointer-events-none">
          {toasts.map((t) => {
            const style =
              t.type === 'danger'
                ? 'border-rose-400/70 bg-rose-950/85 text-rose-100'
                : t.type === 'warning'
                  ? 'border-amber-400/70 bg-amber-950/85 text-amber-100'
                  : t.type === 'impact'
                    ? 'border-orange-400/70 bg-slate-950/85 text-orange-100'
                    : 'border-sky-400/60 bg-slate-950/85 text-sky-100';
            return (
              <div
                key={t.id}
                className={`glass-panel rounded-2xl px-4 py-2.5 border shadow-xl transition-all ${style}`}
              >
                <div className="text-xs font-bold mb-0.5">{t.title}</div>
                <div className="text-[11px] opacity-90 leading-snug">{t.message}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* 曲速跃迁 3D 星光隧道 */}
      <WarpTransitionOverlay
        active={Boolean(warpState?.active)}
        label={warpState?.label || '曲速跃迁中…'}
        onMidpoint={() => warpState?.onMidpointAction()}
        onComplete={() => setWarpState(null)}
      />

      {/* 闯关答对 & 防御高分星空烟花 */}
      <FireworksOverlay burstKey={fireworksKey} />

      {/* iOS 音频解锁全屏启动遮罩 */}
      {!hasStarted && <StartOverlay onStart={handleStartJourney} />}
    </div>
  );
};

export default App;
