import React, { useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import {
  AnyCosmicBodyId,
  CelestialBodyId,
  GalaxyState,
  PhysicsState,
  SlingshotTriggerPayload,
} from '../../types/cosmos';
import { getDeviceQualityProfile } from '../../utils/device';
import { SolarSystemScene } from './SolarSystemScene';
import { NearbyStarsScene } from './NearbyStarsScene';
import { GalaxyGroupScene } from './GalaxyGroupScene';
import { GalaxyInteriorScene } from './GalaxyInteriorScene';
import { CosmicWebScene } from './CosmicWebScene';
import { DefenseBattleScene3D, DefenseBattleSignal } from './DefenseBattleScene3D';
import { CameraController, SceneScope } from './CameraController';

interface CosmosCanvasProps {
  sceneScope: SceneScope;
  physics: PhysicsState;
  galaxyState: GalaxyState;
  defenseBattleSignalRef: React.MutableRefObject<DefenseBattleSignal>;
  selectedBodyId: AnyCosmicBodyId | null;
  onSelectBody: (id: AnyCosmicBodyId) => void;
  onClearSelection: () => void;
  cameraResetSignal: number;
  quickLaunchTrigger: SlingshotTriggerPayload | null;
  onCosmicAlert: (type: 'info' | 'warning' | 'danger' | 'impact', title: string, message: string) => void;
  onSwallowedCountChange: (count: number) => void;
  onCollisionProgressSync: (progress: number) => void;
}

/**
 * 电影级深空银河尘埃带穹顶着色器
 */
const DeepSpaceBackdrop: React.FC = () => {
  const mat = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }

        float fbm(vec3 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.1;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 d = normalize(vDir);
          float galacticLat = d.y * 0.85 + d.x * 0.45 - d.z * 0.26;
          float band = exp(-pow(galacticLat * 4.2, 2.0));
          float coreBulge = exp(-pow(galacticLat * 2.6, 2.0)) * smoothstep(-0.2, 0.9, d.z);

          float clouds = fbm(d * 4.5);
          float dustRift = smoothstep(0.42, 0.68, fbm(d * 9.0 + vec3(2.4)));

          vec3 voidSpace = vec3(0.005, 0.009, 0.022);
          vec3 milkyBlue = vec3(0.045, 0.085, 0.18);
          vec3 milkyGold = vec3(0.14, 0.095, 0.07);
          vec3 nebulaViolet = vec3(0.08, 0.04, 0.14);

          vec3 galaxy = mix(milkyBlue, nebulaViolet, clouds) * band * (0.45 + clouds * 0.9);
          galaxy += milkyGold * coreBulge * 0.45;
          galaxy *= mix(1.0, 0.38, dustRift * band);

          gl_FragColor = vec4(voidSpace + galaxy, 1.0);
        }
      `,
    });
  }, []);

  return (
    <mesh material={mat}>
      <sphereGeometry args={[280, 32, 32]} />
    </mesh>
  );
};

const MultiSpectralStars: React.FC<{ count: number }> = ({ count }) => {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color('#93c5fd'),
      new THREE.Color('#e0f2fe'),
      new THREE.Color('#ffffff'),
      new THREE.Color('#fef3c7'),
      new THREE.Color('#fdba74'),
    ];

    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const inBand = Math.random() < 0.42;
      const phi = inBand
        ? Math.PI / 2 + (Math.random() - 0.5) * 0.48
        : Math.acos(2 * v - 1);
      const r = 145 + Math.random() * 95;

      const x = r * Math.sin(phi) * Math.cos(theta);
      const y = r * Math.cos(phi);
      const z = r * Math.sin(phi) * Math.sin(theta);

      positions[i * 3] = x;
      positions[i * 3 + 1] = y * 0.86 - x * 0.42;
      positions[i * 3 + 2] = z;

      const c = palette[Math.floor(Math.random() * palette.length)];
      const brightness = 0.45 + Math.pow(Math.random(), 2.2) * 0.85;
      colors[i * 3] = c.r * brightness;
      colors[i * 3 + 1] = c.g * brightness;
      colors[i * 3 + 2] = c.b * brightness;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, [count]);

  return (
    <points geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        size={0.75}
        sizeAttenuation
        vertexColors
        transparent
        opacity={0.9}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
};

export const CosmosCanvas: React.FC<CosmosCanvasProps> = ({
  sceneScope,
  physics,
  galaxyState,
  defenseBattleSignalRef,
  selectedBodyId,
  onSelectBody,
  onClearSelection,
  cameraResetSignal,
  quickLaunchTrigger,
  onCosmicAlert,
  onSwallowedCountChange,
  onCollisionProgressSync,
}) => {
  const quality = useMemo(() => getDeviceQualityProfile(), []);
  const bodyPositionsRef = useRef<Record<string, THREE.Vector3>>({
    sun: new THREE.Vector3(0, 0, 0),
  });

  const solarSelectedId =
    sceneScope === 'solar' ? (selectedBodyId as CelestialBodyId | null) : null;

  return (
    <div className="fixed inset-0 w-full h-full">
      <Canvas
        dpr={quality.dpr}
        camera={{ position: [0, 32, 58], fov: 45, near: 0.5, far: 600 }}
        gl={{
          antialias: true,
          powerPreference: quality.isTouchDevice ? 'default' : 'high-performance',
          alpha: false,
          stencil: false,
          depth: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
        }}
        onPointerMissed={() => {
          if (!(sceneScope === 'solar' && physics.slingshotMode)) {
            onClearSelection();
          }
        }}
      >
        <color attach="background" args={['#02040a']} />

        <ambientLight intensity={sceneScope === 'solar' ? 0.13 : 0.35} color="#93b4e8" />
        <hemisphereLight args={['#38bdf8', '#090d1a', 0.12]} />

        <DeepSpaceBackdrop />
        <MultiSpectralStars count={Math.floor(quality.starCount * 0.55)} />
        <Stars
          radius={185}
          depth={60}
          count={Math.floor(quality.starCount * 0.45)}
          factor={3.6}
          saturation={0.28}
          fade={!quality.isTouchDevice}
          speed={quality.isTouchDevice ? 0 : 0.28}
        />

        {/* 1. 太阳系真实物理沙盒 */}
        {sceneScope === 'solar' && (
          <SolarSystemScene
            physics={physics}
            selectedBodyId={solarSelectedId}
            onSelectBody={(id) => onSelectBody(id)}
            bodyPositionsRef={bodyPositionsRef}
            quickLaunchTrigger={quickLaunchTrigger}
            onCosmicAlert={onCosmicAlert}
            onSwallowedCountChange={onSwallowedCountChange}
          />
        )}

        {/* 2. 邻近恒星与系外宜居带（比邻星三星 + TRAPPIST-1 七星 + 参宿四红超巨星） */}
        {sceneScope === 'galaxy-nearby' && (
          <NearbyStarsScene
            galaxyState={galaxyState}
            selectedBodyId={selectedBodyId}
            onSelectBody={(id) => onSelectBody(id)}
            bodyPositionsRef={bodyPositionsRef}
          />
        )}

        {/* 3. 本星系群与宇宙大碰撞 / 流浪黑洞 / 草帽星系 */}
        {sceneScope === 'galaxy-group' && (
          <GalaxyGroupScene
            galaxyState={galaxyState}
            selectedBodyId={selectedBodyId}
            onSelectBody={(id) => onSelectBody(id)}
            onCollisionProgressSync={onCollisionProgressSync}
            bodyPositionsRef={bodyPositionsRef}
          />
        )}

        {/* 4. 星系内部第一视角（人马座 A* 黑洞 + 创生之柱红外透视 + 脉冲星 + 蟹状超新星 + 双星吸积桥） */}
        {sceneScope === 'galaxy-interior' && (
          <GalaxyInteriorScene
            galaxyState={galaxyState}
            selectedBodyId={selectedBodyId}
            onSelectBody={(id) => onSelectBody(id)}
            bodyPositionsRef={bodyPositionsRef}
          />
        )}

        {/* 5. 可观测宇宙终极尺度（拉尼亚凯亚超星系团 + 930 亿光年暗物质宇宙网 & 大爆炸余晖） */}
        {sceneScope === 'galaxy-web' && (
          <CosmicWebScene
            galaxyState={galaxyState}
            selectedBodyId={selectedBodyId}
            onSelectBody={(id) => onSelectBody(id)}
            bodyPositionsRef={bodyPositionsRef}
          />
        )}

        {/* 6. 英语单词行星防御战专属 3D 实时太空战场（地球/火星护盾 + 3 座轨道防卫炮台 + 燃烧陨石逼近与激光击碎爆炸） */}
        {sceneScope === 'defense' && (
          <DefenseBattleScene3D battleSignalRef={defenseBattleSignalRef} />
        )}

        <CameraController
          sceneScope={sceneScope}
          selectedBodyId={selectedBodyId}
          bodyPositionsRef={bodyPositionsRef}
          slingshotMode={physics.slingshotMode}
          telescopeFov={galaxyState.telescopeFov}
          cameraResetSignal={cameraResetSignal}
        />

        {/* 桌面端开启电影级 Bloom 泛光；iPad/触屏端直出主帧缓冲（太阳/黑洞/星系已内置原生体积发光 Shader），彻底消除 WebKit 半浮点 FBO 周期性暗闪 */}
        {quality.enablePostProcessing && (
          <EffectComposer multisampling={0}>
            <Bloom
              mipmapBlur={quality.bloomMipmapBlur}
              luminanceThreshold={sceneScope === 'solar' ? 1.04 : 0.92}
              luminanceSmoothing={0.25}
              intensity={sceneScope === 'solar' ? quality.bloomIntensity : quality.bloomIntensity * 1.15}
              radius={0.68}
            />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
};
