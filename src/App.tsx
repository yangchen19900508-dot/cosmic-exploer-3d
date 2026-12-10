import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnyCosmicBodyId,
  AstronautProgress,
  CelestialBodyId,
  CosmicToast,
  DeepSpaceBodyId,
  EncyclopediaBodyData,
  GalaxyState,
  GameMode,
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
import { SceneScope } from './components/canvas/CameraController';
import { StartOverlay } from './components/StartOverlay';
import { TopNavBar } from './components/TopNavBar';
import { PhysicsControlPanel } from './components/PhysicsControlPanel';
import { GalaxyControlPanel } from './components/GalaxyControlPanel';
import { MissionCenterPanel } from './components/MissionCenterPanel';
import { Episode1MoonExpedition } from './components/expedition/Episode1MoonExpedition';
import { EncyclopediaCard } from './components/EncyclopediaCard';
import { QuickPlanetDock } from './components/QuickPlanetDock';
import { RealScaleBanner } from './components/RealScaleBanner';
import { WarpTransitionOverlay } from './components/WarpTransitionOverlay';
import { FireworksOverlay } from './components/FireworksOverlay';

const STORAGE_KEY = 'cosmic_explorer_3d_progress_v1';

const INITIAL_PHYSICS: PhysicsState = {
  timeScale: 1.0,
  isPaused: false,
  solarMassMultiplier: 1.0,
  scaleMode: 'educational',
  slingshotMode: false,
  slingshotPower: 2.5,
  showOrbits: true,
  showLabels: true,
  resetCounter: 0,
};

const INITIAL_GALAXY: GalaxyState = {
  subView: 'group',
  collisionActive: false,
  collisionPaused: false,
  collisionProgress: 0,
  rogueBlackHoleActive: false,
  telescopeFov: 46,
  showLabels: true,
  resetCounter: 0,
};

const INITIAL_PROGRESS: AstronautProgress = {
  completedMissionIds: [],
  unlockedBadgeIds: [],
  visitedBodies: [],
  stats: {
    gravityExperimented: false,
    cometLaunched: false,
    warpedIntoGalaxy: false,
    collisionWatched: false,
    rogueHoleSpawned: false,
  },
};

function loadSavedProgress(): AstronautProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<AstronautProgress>;
    return {
      completedMissionIds: Array.isArray(parsed.completedMissionIds) ? parsed.completedMissionIds : [],
      unlockedBadgeIds: Array.isArray(parsed.unlockedBadgeIds) ? parsed.unlockedBadgeIds : [],
      visitedBodies: Array.isArray(parsed.visitedBodies) ? parsed.visitedBodies : [],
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

  // 曲速跃迁与星空烟花特效状态
  const [warpState, setWarpState] = useState<{
    active: boolean;
    label: string;
    onMidpointAction: () => void;
  } | null>(null);
  const [fireworksKey, setFireworksKey] = useState(0);

  // 15 关宇航员闯关进度（自动持久化至 localStorage）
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

  // 计算当前 3D 画布应该展示的宇宙尺度
  const sceneScope: SceneScope = useMemo(() => {
    if (mode === 'solar' || mode === 'expedition') return 'solar';
    if (mode === 'galaxy') {
      return galaxyState.subView === 'interior' ? 'galaxy-interior' : 'galaxy-group';
    }
    return missionScopeOverride;
  }, [mode, galaxyState.subView, missionScopeOverride]);

  // 订阅语音播报状态与静音状态
  useEffect(() => {
    const unsubSpeech = speechEngine.subscribe((id) => setSpeakingId(id));
    const unsubMute = audioEngine.subscribeMute((muted) => setIsMuted(muted));
    return () => {
      unsubSpeech();
      unsubMute();
    };
  }, []);

  // 持久化保存宇航员进度
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // 忽略私密浏览模式配额限制
    }
  }, [progress]);

  // iPad Safari 防误触双指缩放手势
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

  const handleStartJourney = () => {
    audioEngine.unlock();
    audioEngine.playWarp();
    setHasStarted(true);
    pushToast(
      'info',
      '🎙️ 星际播报员已连线！',
      '点击任意星球即可收听太空播报员实时科普，顶部可随时切换本星系群、黑洞与 15 关闯关！',
    );
    // 在点击事件栈内同步直接播放迎宾真人配音，彻底避免 Safari 异步拦截回退机械音
    speechEngine.speak(
      'welcome',
      '星际探索号，全部系统就绪。欢迎登舰，小小宇航员。点击任意一颗星球，就能听我为你讲述深空里的秘密。',
      'welcome.mp3',
      false,
    );
  };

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

    if (nextMode === 'galaxy' && mode === 'solar') {
      triggerWarpTransition('超光速引擎启动 · 正在飞往本星系群深空…', () => {
        setGalaxyState((prev) => ({ ...prev, subView: 'group' }));
        setMode('galaxy');
      });
      return;
    }

    setMode(nextMode);
  };

  const handleTriggerGalaxyWarp = useCallback(
    (targetSubView: 'group' | 'interior') => {
      const label =
        targetSubView === 'interior'
          ? '曲速引擎满载 · 正在跃迁至银河系核心黑洞！'
          : '曲速返航 · 正在脱离星系旋臂回到本星系群…';

      triggerWarpTransition(label, () => {
        setSelectedBodyId(null);
        setGalaxyState((prev) => ({
          ...prev,
          subView: targetSubView,
          telescopeFov: 46,
        }));
        if (mode === 'mission') {
          setMissionScopeOverride(targetSubView === 'interior' ? 'galaxy-interior' : 'galaxy-group');
        }
        if (targetSubView === 'interior') {
          updateProgressWithBadges((prev) => ({
            ...prev,
            stats: { ...prev.stats, warpedIntoGalaxy: true },
          }));
        }
      });
    },
    [mode, triggerWarpTransition, updateProgressWithBadges],
  );

  const handleUpdatePhysics = useCallback(
    (partial: Partial<PhysicsState>) => {
      setPhysics((prev) => {
        if (partial.slingshotMode !== undefined && partial.slingshotMode !== prev.slingshotMode) {
          audioEngine.playClick();
        }
        return { ...prev, ...partial };
      });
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
    [updateProgressWithBadges],
  );

  const handleResetSolarSystem = useCallback(() => {
    audioEngine.playChime();
    speechEngine.stop();
    setPhysics((prev) => ({
      ...INITIAL_PHYSICS,
      scaleMode: prev.scaleMode,
      showOrbits: prev.showOrbits,
      showLabels: prev.showLabels,
      resetCounter: prev.resetCounter + 1,
    }));
    setSelectedBodyId(null);
    setCameraResetSignal((n) => n + 1);
    pushToast('info', '✨ 太阳系已恢复原状', '太阳质量已重置为 1.0x，八大行星全部回到稳定轨道！');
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
      audioEngine.playSelectPlanet();
      speechEngine.stop();
      setSelectedBodyId(id);

      setPhysics((prev) => (prev.slingshotMode ? { ...prev, slingshotMode: false } : prev));

      // 记录访问过的天体以解锁探索勋章
      updateProgressWithBadges((prev) =>
        prev.visitedBodies.includes(id)
          ? prev
          : { ...prev, visitedBodies: [...prev.visitedBodies, id] },
      );

      // 如果当前在闯关模式，检测是否命中【3D 寻星任务】目标天体！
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
    speechEngine.stop();
    setSelectedBodyId(null);
  }, []);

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

  const selectedBody: EncyclopediaBodyData | null = useMemo(() => {
    if (!selectedBodyId) return null;
    if (selectedBodyId in SOLAR_BODY_MAP) {
      return SOLAR_BODY_MAP[selectedBodyId as SolarBodyId];
    }
    if (selectedBodyId in DEEP_SPACE_MAP) {
      return DEEP_SPACE_MAP[selectedBodyId as DeepSpaceBodyId];
    }
    return null;
  }, [selectedBodyId]);

  const isSelectedSolar = Boolean(selectedBodyId && selectedBodyId in SOLAR_BODY_MAP);

  return (
    <div className="relative w-full h-full overflow-hidden bg-space-950 select-none">
      {/* 3D 宇宙主画布（进入第 1 集全屏登月远征时暂停并卸载，杜绝背景露底并让 iPad 更清凉流畅） */}
      {mode !== 'expedition' && (
        <CosmosCanvas
          sceneScope={sceneScope}
          physics={physics}
          galaxyState={galaxyState}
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
      )}

      {/* 顶部模式切换栏 + 全景重置 + 全局静音 */}
      {hasStarted && (
        <TopNavBar
          mode={mode}
          onModeChange={handleModeChange}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          onResetCamera={handleResetCamera}
          hasSelection={selectedBodyId !== null}
          completedMissionsCount={progress.completedMissionIds.length}
          totalMissionsCount={ASTRONAUT_MISSIONS.length}
        />
      )}

      {/* 太阳系真实距离参考提示横幅 */}
      {hasStarted && mode === 'solar' && physics.scaleMode === 'real-reference' && (
        <RealScaleBanner />
      )}

      {/* 左侧控制台：根据三大模式自动切换 */}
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
          onUpdateGalaxy={(partial) => setGalaxyState((prev) => ({ ...prev, ...partial }))}
          onStartCollision={handleStartCollision}
          onToggleRogueBlackHole={handleToggleRogueBlackHole}
          onResetGalaxy={handleResetGalaxy}
          onTriggerWarp={handleTriggerGalaxyWarp}
          onSelectDeepBody={(id) => handleSelectBody(id)}
        />
      )}

      {hasStarted && mode === 'mission' && (
        <MissionCenterPanel
          progress={progress}
          activeMissionIndex={activeMissionIndex}
          currentSceneScope={sceneScope}
          lastRewardBanner={lastRewardBanner}
          onSelectMissionIndex={handleSelectMissionIndex}
          onAnswerQuiz={handleAnswerQuiz}
          onJumpToMissionScope={handleJumpToMissionScope}
          onResetProgress={handleResetProgress}
        />
      )}

      {/* 第 1 集互动电影远征：《呦呦与来奇的登月首航》 */}
      {hasStarted && mode === 'expedition' && (
        <Episode1MoonExpedition
          onCelebrationBurst={() => setFireworksKey((k) => k + 1)}
          onEpisodeCompleted={() => {
            pushToast(
              'info',
              '🌙 第 1 集登月首航圆满通关！',
              '呦呦舰长与小狗来奇解锁「月球南极先锋勋章」，随时可重玩任意关卡！',
            );
          }}
        />
      )}

      {/* 右侧儿童友好科普百科卡片 + 太空播报员真人语音 */}
      {hasStarted && mode !== 'expedition' && selectedBody && (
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

      {/* 底部快捷天体选择栏（随当前宇宙尺度自动切换列表） */}
      {hasStarted && mode !== 'expedition' && (
        <QuickPlanetDock
          sceneScope={sceneScope}
          selectedBodyId={selectedBodyId}
          onSelectBody={handleSelectBody}
        />
      )}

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

      {/* 曲速跃迁 3D 星光隧道（兼容 Google Flow 外部视频替换） */}
      <WarpTransitionOverlay
        active={Boolean(warpState?.active)}
        label={warpState?.label || '曲速跃迁中…'}
        onMidpoint={() => warpState?.onMidpointAction()}
        onComplete={() => setWarpState(null)}
      />

      {/* 闯关答对 & 勋章解锁全屏星空烟花 */}
      <FireworksOverlay burstKey={fireworksKey} />

      {/* iOS 音频解锁全屏启动遮罩 */}
      {!hasStarted && <StartOverlay onStart={handleStartJourney} />}
    </div>
  );
};

export default App;
