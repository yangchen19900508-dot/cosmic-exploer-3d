import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { CelestialBodyData, CelestialBodyId, PhysicsState, SlingshotTriggerPayload } from '../../types/cosmos';
import { BASE_SOLAR_MU, SOLAR_BODY_MAP, SOLAR_SYSTEM_BODIES } from '../../data/solarSystemData';
import {
  getEarthCloudsTexture,
  getPlanetRingTexture,
  getPlanetTexture,
  tryLoadExternalTexture,
} from '../../utils/proceduralTextures';
import { getDeviceQualityProfile } from '../../utils/device';
import { audioEngine } from '../../utils/audioEngine';
import { SunShader } from './SunShader';
import { AsteroidBelt } from './AsteroidBelt';
import { CometSlingshotSystem } from './CometSlingshotSystem';
import {
  DirectionalAtmosphere,
  EarthCloudsMesh,
  EarthSurfaceMesh,
  GasGiantHDMesh,
  IceGiantHDMesh,
  RockyPlanetHDMesh,
  ShadowedPlanetRing,
  VenusHDMesh,
} from './PlanetShaders';
import {
  EarthFeaturesLayer,
  MarsFeaturesLayer,
  MoonLandmarksLayer,
  SaturnFeaturesLayer,
  SolarCMEWave,
  VenusFeaturesLayer,
  VoyagerProbeMesh,
} from './PlanetRealismLayers';

interface SolarSystemSceneProps {
  physics: PhysicsState;
  selectedBodyId: CelestialBodyId | null;
  onSelectBody: (id: CelestialBodyId) => void;
  bodyPositionsRef: React.MutableRefObject<Record<string, THREE.Vector3>>;
  quickLaunchTrigger: SlingshotTriggerPayload | null;
  onCosmicAlert: (type: 'info' | 'warning' | 'danger' | 'impact', title: string, message: string) => void;
  onSwallowedCountChange: (count: number) => void;
}

interface PlanetPhysicsBody {
  id: CelestialBodyId;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  swallowed: boolean;
  escapedNotified: boolean;
  trail: THREE.Vector3[];
  trailSampleAcc: number;
}

/**
 * 构建径向 UV 映射的立体行星光环几何体，让卡西尼环缝与细腻微环带清晰呈现
 */
function createRadialRingGeometry(innerRadius: number, outerRadius: number, segments = 108): THREE.RingGeometry {
  const geo = new THREE.RingGeometry(innerRadius, outerRadius, segments, 1);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const v3 = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v3.fromBufferAttribute(pos, i);
    const radius = v3.length();
    const u = (radius - innerRadius) / (outerRadius - innerRadius);
    uv.setXY(i, Math.max(0, Math.min(1, u)), 0.5);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * 木星四大伽利略卫星（木卫一 Io、木卫二 Europa、木卫三 Ganymede、木卫四 Callisto）
 * 大幅提升近距离观测木星时的真实宇宙细节与精致感
 */
const GALILEAN_MOONS = [
  { name: 'Io', radius: 0.14, orbit: 2.85, speed: 1.9, color: '#eab308', phase: 0.2 },
  { name: 'Europa', radius: 0.125, orbit: 3.35, speed: 1.35, color: '#dbeafe', phase: 2.0 },
  { name: 'Ganymede', radius: 0.19, orbit: 4.05, speed: 0.92, color: '#cbd5e1', phase: 3.9 },
  { name: 'Callisto', radius: 0.165, orbit: 4.85, speed: 0.62, color: '#94a3b8', phase: 5.2 },
];

const GalileanMoons: React.FC<{ timeScale: number; isPaused: boolean }> = ({
  timeScale,
  isPaused,
}) => {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const anglesRef = useRef<number[]>(GALILEAN_MOONS.map((m) => m.phase));

  useFrame((_, delta) => {
    if (isPaused) return;
    const dt = Math.min(delta, 0.05) * Math.min(timeScale, 4);
    for (let i = 0; i < GALILEAN_MOONS.length; i++) {
      const m = GALILEAN_MOONS[i];
      anglesRef.current[i] += m.speed * dt;
      const grp = refs.current[i];
      if (grp) {
        const a = anglesRef.current[i];
        grp.position.set(Math.cos(a) * m.orbit, Math.sin(a * 2) * 0.06, Math.sin(a) * m.orbit);
        grp.rotation.y += dt * 0.8;
      }
    }
  });

  return (
    <group>
      {GALILEAN_MOONS.map((m, idx) => (
        <group
          key={m.name}
          ref={(el) => {
            refs.current[idx] = el;
          }}
        >
          <mesh>
            <sphereGeometry args={[m.radius, 18, 18]} />
            <meshStandardMaterial color={m.color} roughness={0.82} metalness={0.05} />
          </mesh>
          {/* 木卫一 Io：太阳系最活跃硫磺活火山羽流 */}
          {m.name === 'Io' && (
            <mesh position={[0, m.radius + 0.09, 0]}>
              <coneGeometry args={[0.065, 0.22, 10, 1, true]} />
              <meshBasicMaterial
                color="#fb923c"
                transparent
                opacity={0.78}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          )}
          {/* 木卫二 Europa：冰壳裂缝喷出冰水羽流 */}
          {m.name === 'Europa' && (
            <mesh position={[0, -m.radius - 0.08, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.055, 0.19, 10, 1, true]} />
              <meshBasicMaterial
                color="#7dd3fc"
                transparent
                opacity={0.62}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
};

/** 外太阳系柯伊伯带冰块碎岩环（环绕海王星至冥王星之外） */
const KuiperBelt: React.FC<{ isPaused: boolean; timeScale: number }> = ({ isPaused, timeScale }) => {
  const { isTouchDevice } = getDeviceQualityProfile();
  const pointsRef = useRef<THREE.Points>(null);

  const geo = useMemo(() => {
    const count = isTouchDevice ? 500 : 1100;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c1 = new THREE.Color('#93c5fd');
    const c2 = new THREE.Color('#cbd5e1');
    const c3 = new THREE.Color('#a5b4fc');
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const r = 54 + Math.random() * 11.5;
      const a = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 3.8;
      positions[i * 3 + 2] = Math.sin(a) * r;

      tmp.copy(i % 3 === 0 ? c1 : i % 3 === 1 ? c2 : c3);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  }, [isTouchDevice]);

  useEffect(() => () => geo.dispose(), [geo]);

  useFrame((_, delta) => {
    if (!isPaused && pointsRef.current) {
      pointsRef.current.rotation.y += Math.min(delta, 0.05) * Math.min(timeScale, 4) * 0.012;
    }
  });

  return (
    <points ref={pointsRef} geometry={geo}>
      <pointsMaterial size={0.22} vertexColors transparent opacity={0.52} depthWrite={false} />
    </points>
  );
};

const ReferenceOrbitRing: React.FC<{ radius: number; color: string; inclination: number }> = ({
  radius,
  color,
  inclination,
}) => {
  const lineObj = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segs = 144;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(
        new THREE.Vector3(
          Math.cos(a) * radius,
          Math.sin(a) * Math.sin(inclination) * radius * 0.12,
          Math.sin(a) * radius,
        ),
      );
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    return line;
  }, [radius, color, inclination]);

  useEffect(() => {
    return () => {
      lineObj.geometry.dispose();
      (lineObj.material as THREE.Material).dispose();
    };
  }, [lineObj]);

  return <primitive object={lineObj} />;
};

interface PlanetNodeProps {
  data: CelestialBodyData;
  isSelected: boolean;
  showLabel: boolean;
  showLandmarks: boolean;
  marsDustStorm: boolean;
  venusRadarView: boolean;
  solarFlareActive: boolean;
  showTrail: boolean;
  swallowed: boolean;
  timeScale: number;
  isPaused: boolean;
  trailLength: number;
  onSelect: (id: CelestialBodyId) => void;
  groupRefCallback: (el: THREE.Group | null) => void;
  trailLineCallback: (line: THREE.Line | null) => void;
}

const PlanetNode: React.FC<PlanetNodeProps> = ({
  data,
  isSelected,
  showLabel,
  showLandmarks,
  marsDustStorm,
  venusRadarView,
  solarFlareActive,
  showTrail,
  swallowed,
  timeScale,
  isPaused,
  trailLength,
  onSelect,
  groupRefCallback,
  trailLineCallback,
}) => {
  const { sphereSegments } = getDeviceQualityProfile();
  const spinRef = useRef<THREE.Mesh>(null);
  const cloudsRef = useRef<THREE.Mesh>(null);
  const planetCenterRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const localGroupRef = useRef<THREE.Group | null>(null);

  const [surfaceMap, setSurfaceMap] = useState<THREE.Texture>(() => getPlanetTexture(data.id));
  const [cloudMap, setCloudMap] = useState<THREE.Texture | null>(() =>
    data.hasClouds ? getEarthCloudsTexture() : null,
  );
  const [bumpMap, setBumpMap] = useState<THREE.Texture | null>(null);
  const [normalMap, setNormalMap] = useState<THREE.Texture | null>(null);
  const [specularMap, setSpecularMap] = useState<THREE.Texture | null>(null);
  const [nightMap, setNightMap] = useState<THREE.Texture | null>(null);

  // 自动优先加载 public/assets/textures/ 下的 NASA 级高清 PBR 贴图
  useEffect(() => {
    tryLoadExternalTexture(data.externalTextureFile, (extTex) => setSurfaceMap(extTex), false);
    if (data.externalCloudFile) {
      tryLoadExternalTexture(data.externalCloudFile, (extCloud) => setCloudMap(extCloud), false);
    }
    if (data.externalBumpFile) {
      tryLoadExternalTexture(data.externalBumpFile, (t) => setBumpMap(t), true);
    }
    if (data.externalNormalFile) {
      tryLoadExternalTexture(data.externalNormalFile, (t) => setNormalMap(t), true);
    }
    if (data.externalSpecularFile) {
      tryLoadExternalTexture(data.externalSpecularFile, (t) => setSpecularMap(t), true);
    }
    if (data.externalNightFile) {
      tryLoadExternalTexture(data.externalNightFile, (t) => setNightMap(t), false);
    }
  }, [
    data.externalTextureFile,
    data.externalCloudFile,
    data.externalBumpFile,
    data.externalNormalFile,
    data.externalSpecularFile,
    data.externalNightFile,
  ]);

  const ringGeo = useMemo(() => {
    if (!data.ring) return null;
    return createRadialRingGeometry(data.ring.innerRadius, data.ring.outerRadius, 108);
  }, [data.ring]);

  const ringTex = useMemo(() => {
    if (!data.ring) return null;
    if (data.id === 'saturn' || data.id === 'uranus') {
      return getPlanetRingTexture(data.id);
    }
    return null;
  }, [data.id, data.ring]);

  const trailLineObj = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(trailLength * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setDrawRange(0, 0);
    const mat = new THREE.LineBasicMaterial({
      color: data.orbitColor,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    return line;
  }, [data.orbitColor, trailLength]);

  useEffect(() => {
    trailLineCallback(trailLineObj);
    return () => {
      trailLineCallback(null);
      trailLineObj.geometry.dispose();
      (trailLineObj.material as THREE.Material).dispose();
      ringGeo?.dispose();
    };
  }, [trailLineObj, trailLineCallback, ringGeo]);

  useFrame((_, delta) => {
    if (swallowed) return;
    if (localGroupRef.current) {
      planetCenterRef.current.copy(localGroupRef.current.position);
    }
    const dt = isPaused ? 0 : Math.min(delta, 0.05) * Math.min(timeScale, 4);
    if (spinRef.current) {
      spinRef.current.rotation.y += data.rotationSpeed * dt;
    }
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += data.rotationSpeed * 1.16 * dt;
    }
  });

  const atmoIntensity =
    data.id === 'earth'
      ? 0.82
      : data.id === 'venus'
        ? 0.62
        : data.id === 'mars'
          ? 0.42
          : data.id === 'neptune' || data.id === 'uranus'
            ? 0.52
            : 0.32;

  return (
    <>
      {/* 动态实时轨迹线 */}
      {showTrail && !swallowed && data.id !== 'moon' && <primitive object={trailLineObj} />}

      <group
        ref={(el) => {
          localGroupRef.current = el;
          groupRefCallback(el);
        }}
        visible={!swallowed}
      >
        {/* 行星自转轴倾角容器 */}
        <group rotation={[0, 0, data.axialTilt]}>
          {data.id === 'voyager1' ? (
            <VoyagerProbeMesh onClick={() => onSelect(data.id)} />
          ) : data.id === 'earth' ? (
            /* 地球专属电影级着色器：白天海洋高光 + 山脉法线 + 夕阳晨昏线 + 黑夜城市灯火 */
            <EarthSurfaceMesh
              radius={data.radius}
              segments={sphereSegments}
              dayMap={surfaceMap}
              nightMap={nightMap}
              specularMap={specularMap}
              normalMap={normalMap}
              onClick={() => onSelect(data.id)}
              spinRef={spinRef}
            />
          ) : data.id === 'jupiter' || data.id === 'saturn' ? (
            /* 木星 & 土星专属高清流体云带着色器（GPU 无限分辨率细密湍流 + 丝绸条纹） */
            <GasGiantHDMesh
              radius={data.radius}
              segments={sphereSegments}
              map={surfaceMap}
              isJupiter={data.id === 'jupiter'}
              isPaused={isPaused}
              onClick={() => onSelect(data.id)}
              spinRef={spinRef}
            />
          ) : data.id === 'neptune' || data.id === 'uranus' ? (
            /* 海王星 & 天王星 4K 级无限分辨率程序化流体云带（彻底替换低清糊图） */
            <IceGiantHDMesh
              radius={data.radius}
              segments={sphereSegments}
              isNeptune={data.id === 'neptune'}
              isPaused={isPaused}
              onClick={() => onSelect(data.id)}
              spinRef={spinRef}
            />
          ) : data.id === 'venus' ? (
            /* 金星高速流动硫酸云 + 云中隐约闪电 */
            <VenusHDMesh
              radius={data.radius}
              segments={sphereSegments}
              map={surfaceMap}
              isPaused={isPaused}
              onClick={() => onSelect(data.id)}
              spinRef={spinRef}
            />
          ) : (
            /* 火星 / 月球 / 水星 / 冥王星高清凹凸浮雕 + 砂岩微粒着色器 */
            <RockyPlanetHDMesh
              radius={data.radius}
              segments={sphereSegments}
              map={surfaceMap}
              bumpMap={bumpMap}
              isMars={data.id === 'mars'}
              reliefStrength={data.id === 'mars' ? 1.35 : 1.2}
              dispScale={data.id === 'mars' ? 0.055 : 0.025}
              onClick={() => onSelect(data.id)}
              spinRef={spinRef}
            />
          )}

          {/* 地球动态方向光照云层 + 南北极极光 + 国际空间站 */}
          {data.hasClouds && cloudMap && (
            <EarthCloudsMesh
              radius={data.radius * 1.016}
              segments={sphereSegments}
              cloudMap={cloudMap}
              cloudsRef={cloudsRef}
            />
          )}
          {data.id === 'earth' && (
            <EarthFeaturesLayer
              radius={data.radius}
              solarFlareActive={solarFlareActive}
              showLandmarks={showLandmarks}
              isSelected={isSelected}
              isPaused={isPaused}
            />
          )}

          {/* 火星立体奥林帕斯山火山锥 + 全球沙尘暴 + 探测车地标 */}
          {data.id === 'mars' && (
            <MarsFeaturesLayer
              radius={data.radius}
              dustStormActive={marsDustStorm}
              showLandmarks={showLandmarks}
              isSelected={isSelected}
              isPaused={isPaused}
            />
          )}

          {/* 金星雷达剥云透视活火山熔岩层 */}
          {data.id === 'venus' && (
            <VenusFeaturesLayer
              radius={data.radius}
              radarView={venusRadarView}
              isPaused={isPaused}
              showLandmarks={showLandmarks}
              isSelected={isSelected}
            />
          )}

          {/* 月球真实人类登月里程碑 */}
          {data.id === 'moon' && (
            <MoonLandmarksLayer
              radius={data.radius}
              showLandmarks={showLandmarks}
              isSelected={isSelected}
            />
          )}

          {/* 方向性瑞利大气散射光晕（仅向阳面边缘发光，告别塑料壳感） */}
          {data.atmosphereColor && (
            <DirectionalAtmosphere
              radius={data.radius * (data.id === 'earth' ? 1.075 : 1.055)}
              color={data.atmosphereColor}
              sunsetColor={data.id === 'earth' ? '#fb923c' : data.atmosphereColor}
              intensity={atmoIntensity}
            />
          )}

          {/* 土星与天王星立体光环（带真实解析行星阴影投射） */}
          {data.ring && ringGeo && ringTex && (
            <ShadowedPlanetRing
              geometry={ringGeo}
              ringTexture={ringTex}
              planetRadius={data.radius}
              opacity={data.ring.opacity}
              planetCenterRef={planetCenterRef}
              onClick={() => onSelect(data.id)}
            />
          )}

          {/* 土星 3D 悬浮碎冰颗粒环 + 北极六边形风暴 + 土卫二冰喷泉 */}
          {data.id === 'saturn' && data.ring && (
            <SaturnFeaturesLayer
              radius={data.radius}
              ringInner={data.ring.innerRadius}
              ringOuter={data.ring.outerRadius}
              timeScale={timeScale}
              isPaused={isPaused}
            />
          )}

          {/* 木星四大伽利略卫星系统（含木卫一活火山 + 木卫二冰喷泉） */}
          {data.id === 'jupiter' && (
            <GalileanMoons timeScale={timeScale} isPaused={isPaused} />
          )}
        </group>

        {/* 选中时的科幻锁定圆环 */}
        {isSelected && (
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[data.radius * 1.44, data.radius * 1.54, 48]} />
            <meshBasicMaterial
              color="#38bdf8"
              transparent
              opacity={0.92}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
          </mesh>
        )}

        {/* iPad 友好恒定尺寸小巧名牌（选中聚焦该星球后自动隐藏，绝不遮挡星体特写！） */}
        {showLabel && !swallowed && !isSelected && (
          <Html
            position={[0, data.radius + (data.id === 'moon' ? 0.45 : 0.75), 0]}
            center
            zIndexRange={[10, 0]}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(data.id);
              }}
              className="px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap border shadow-md cursor-pointer bg-slate-950/80 border-slate-500/50 text-slate-100 hover:border-sky-400/80 hover:text-white transition-colors"
            >
              {data.name}
            </button>
          </Html>
        )}
      </group>
    </>
  );
};

export const SolarSystemScene: React.FC<SolarSystemSceneProps> = ({
  physics,
  selectedBodyId,
  onSelectBody,
  bodyPositionsRef,
  quickLaunchTrigger,
  onCosmicAlert,
  onSwallowedCountChange,
}) => {
  const { trailLength } = getDeviceQualityProfile();
  const planetGroupRefs = useRef<Record<string, THREE.Group | null>>({});
  const trailLineRefs = useRef<Record<string, THREE.Line | null>>({});
  const physicsBodiesRef = useRef<Record<string, PlanetPhysicsBody>>({});
  const swallowedSetRef = useRef<Set<CelestialBodyId>>(new Set());
  const externalExplosionRef = useRef<((pos: THREE.Vector3, color: string, scale?: number) => void) | null>(null);

  const [swallowedIds, setSwallowedIds] = useState<Set<CelestialBodyId>>(new Set());
  const moonAngleRef = useRef<number>(SOLAR_BODY_MAP.moon.initialAngle);

  const planets = useMemo(() => SOLAR_SYSTEM_BODIES.filter((b) => b.id !== 'sun'), []);

  const initSolarPhysics = () => {
    const map: Record<string, PlanetPhysicsBody> = {};
    bodyPositionsRef.current.sun = new THREE.Vector3(0, 0, 0);

    for (const p of planets) {
      if (p.id === 'moon') continue;
      const r = p.orbitRadius;
      const angle = p.initialAngle;
      const speed = Math.sqrt(BASE_SOLAR_MU / r);

      const pos = new THREE.Vector3(
        Math.cos(angle) * r,
        Math.sin(angle) * Math.sin(p.orbitInclination) * r * 0.12,
        Math.sin(angle) * r,
      );
      const vel = new THREE.Vector3(
        -Math.sin(angle) * speed,
        Math.cos(angle) * Math.sin(p.orbitInclination) * speed * 0.12,
        Math.cos(angle) * speed,
      );

      map[p.id] = {
        id: p.id,
        pos,
        vel,
        swallowed: false,
        escapedNotified: false,
        trail: [pos.clone()],
        trailSampleAcc: 0,
      };
      bodyPositionsRef.current[p.id] = pos.clone();
    }

    moonAngleRef.current = SOLAR_BODY_MAP.moon.initialAngle;
    const earthPos = map.earth.pos;
    bodyPositionsRef.current.moon = new THREE.Vector3(
      earthPos.x + Math.cos(moonAngleRef.current) * SOLAR_BODY_MAP.moon.orbitRadius,
      earthPos.y,
      earthPos.z + Math.sin(moonAngleRef.current) * SOLAR_BODY_MAP.moon.orbitRadius,
    );

    physicsBodiesRef.current = map;
    swallowedSetRef.current = new Set();
    setSwallowedIds(new Set());
    onSwallowedCountChange(0);

    Object.values(trailLineRefs.current).forEach((line) => {
      if (line) {
        line.geometry.setDrawRange(0, 0);
      }
    });
  };

  useEffect(() => {
    initSolarPhysics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [physics.resetCounter]);

  useFrame((_, delta) => {
    const rawDt = Math.min(delta, 0.05);
    const dt = physics.isPaused ? 0 : rawDt * physics.timeScale;
    const mu = BASE_SOLAR_MU * physics.solarMassMultiplier;
    const sunVisualRadius =
      SOLAR_BODY_MAP.sun.radius * (0.78 + 0.22 * Math.pow(physics.solarMassMultiplier, 0.42));

    const subSteps = 4;
    const subDt = dt / subSteps;

    for (const pData of planets) {
      if (pData.id === 'moon') continue;
      const body = physicsBodiesRef.current[pData.id];
      if (!body || body.swallowed) continue;

      if (dt > 0) {
        for (let s = 0; s < subSteps; s++) {
          const rSq = body.pos.lengthSq() + 0.35;
          const r = Math.sqrt(rSq);
          const accelMag = -mu / (rSq * r);

          body.vel.addScaledVector(body.pos, accelMag * subDt);
          body.pos.addScaledVector(body.vel, subDt);

          if (r < sunVisualRadius + pData.radius * 0.55) {
            body.swallowed = true;
            swallowedSetRef.current.add(pData.id);
            if (pData.id === 'earth') {
              swallowedSetRef.current.add('moon');
            }
            setSwallowedIds(new Set(swallowedSetRef.current));
            onSwallowedCountChange(swallowedSetRef.current.size);

            externalExplosionRef.current?.(body.pos, '#f97316', 1.65);
            audioEngine.playImpactExplosion(1.1);
            onCosmicAlert(
              'danger',
              `☀️ ${pData.name}被太阳吞噬了！`,
              `太阳引力过强（${physics.solarMassMultiplier.toFixed(1)}x），${pData.name}坠入了炽热日冕！可随时点击“重置太阳系”恢复。`,
            );
            break;
          }
        }

        if (!body.swallowed && !body.escapedNotified && body.pos.length() > Math.max(92, pData.orbitRadius * 2.15)) {
          body.escapedNotified = true;
          onCosmicAlert(
            'warning',
            `🚀 ${pData.name}正在挣脱太阳引力！`,
            `太阳引力太弱（${physics.solarMassMultiplier.toFixed(1)}x），${pData.name}已变成一颗流浪行星飞向深空！`,
          );
        }

        body.trailSampleAcc += dt;
        const sampleInterval = Math.max(0.05, pData.orbitRadius * 0.008);
        if (body.trailSampleAcc >= sampleInterval && !body.swallowed) {
          body.trailSampleAcc = 0;
          body.trail.push(body.pos.clone());
          if (body.trail.length > trailLength) {
            body.trail.shift();
          }

          const line = trailLineRefs.current[pData.id];
          if (line) {
            const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
            for (let i = 0; i < body.trail.length; i++) {
              const pt = body.trail[i];
              attr.setXYZ(i, pt.x, pt.y, pt.z);
            }
            attr.needsUpdate = true;
            line.geometry.setDrawRange(0, body.trail.length);
          }
        }
      }

      const grp = planetGroupRefs.current[pData.id];
      if (grp) {
        grp.position.copy(body.pos);
      }
      bodyPositionsRef.current[pData.id] = body.pos.clone();
    }

    const earthBody = physicsBodiesRef.current.earth;
    const moonGrp = planetGroupRefs.current.moon;
    if (earthBody && !earthBody.swallowed && moonGrp) {
      moonAngleRef.current += dt * 1.95;
      const mData = SOLAR_BODY_MAP.moon;
      const mx = earthBody.pos.x + Math.cos(moonAngleRef.current) * mData.orbitRadius;
      const my = earthBody.pos.y + Math.sin(moonAngleRef.current) * 0.22;
      const mz = earthBody.pos.z + Math.sin(moonAngleRef.current) * mData.orbitRadius;
      moonGrp.position.set(mx, my, mz);
      bodyPositionsRef.current.moon = moonGrp.position.clone();
    }
  });

  return (
    <group>
      {/* 太阳及 NASA SDO 级 3D 等离子体/日珥/体积日冕着色器 + 日冕风暴波 */}
      <SunShader
        radius={SOLAR_BODY_MAP.sun.radius}
        solarMassMultiplier={physics.solarMassMultiplier}
        timeScale={physics.timeScale}
        isPaused={physics.isPaused}
        onSelect={() => onSelectBody('sun')}
      />
      <SolarCMEWave active={physics.solarFlareActive} isPaused={physics.isPaused} />

      {/* 标准参考圆轨道虚影 */}
      {physics.showOrbits &&
        planets
          .filter((p) => p.id !== 'moon')
          .map((p) => (
            <ReferenceOrbitRing
              key={`ref-${p.id}`}
              radius={p.orbitRadius}
              color={p.orbitColor}
              inclination={p.orbitInclination}
            />
          ))}

      {/* 八大行星 + 月球 + 冥王星 + 旅行者 1 号 + 木星/土星卫星奇观 */}
      {planets.map((p) => (
        <PlanetNode
          key={p.id}
          data={p}
          isSelected={selectedBodyId === p.id}
          showLabel={physics.showLabels}
          showLandmarks={physics.showLandmarks}
          marsDustStorm={physics.marsDustStorm}
          venusRadarView={physics.venusRadarView}
          solarFlareActive={physics.solarFlareActive}
          showTrail={physics.showOrbits}
          swallowed={swallowedIds.has(p.id)}
          timeScale={physics.timeScale}
          isPaused={physics.isPaused}
          trailLength={trailLength}
          onSelect={onSelectBody}
          groupRefCallback={(el) => {
            planetGroupRefs.current[p.id] = el;
          }}
          trailLineCallback={(line) => {
            trailLineRefs.current[p.id] = line;
          }}
        />
      ))}

      {/* 主小行星带 + 外太阳系柯伊伯带 */}
      <AsteroidBelt
        timeScale={physics.timeScale}
        isPaused={physics.isPaused}
        solarMassMultiplier={physics.solarMassMultiplier}
      />
      <KuiperBelt isPaused={physics.isPaused} timeScale={physics.timeScale} />

      {/* 弹弓彗星发射与撞击粒子爆炸系统 */}
      <CometSlingshotSystem
        slingshotMode={physics.slingshotMode}
        slingshotPower={physics.slingshotPower}
        solarMassMultiplier={physics.solarMassMultiplier}
        timeScale={physics.timeScale}
        isPaused={physics.isPaused}
        resetCounter={physics.resetCounter}
        bodyPositionsRef={bodyPositionsRef}
        swallowedSetRef={swallowedSetRef}
        quickLaunchTrigger={quickLaunchTrigger}
        externalExplosionRef={externalExplosionRef}
        onImpactEvent={(bodyId, msg) => {
          onCosmicAlert('impact', `☄️ 彗星撞击了${SOLAR_BODY_MAP[bodyId].name}！`, msg);
        }}
      />
    </group>
  );
};
