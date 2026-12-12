import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { DeepSpaceBodyId, GalaxyState } from '../../types/cosmos';
import { DEEP_SPACE_MAP } from '../../data/deepSpaceData';
import { getDeviceQualityProfile } from '../../utils/device';

interface NearbyStarsSceneProps {
  galaxyState: GalaxyState;
  selectedBodyId: string | null;
  onSelectBody: (id: DeepSpaceBodyId) => void;
  bodyPositionsRef: React.MutableRefObject<Record<string, THREE.Vector3>>;
}

/** 沸腾红超巨星参宿四专属着色器（表面巨大对流气泡翻涌） */
const betelgeuseVertexShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vPos;
  void main() {
    vNormal = normalize(normal);
    vPos = position;
    float pulse = sin(position.x * 1.1 + uTime * 1.3) * cos(position.y * 1.1 - uTime * 0.9) * sin(position.z * 1.1 + uTime * 1.1);
    vec3 displaced = position + normal * pulse * 0.35;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

const betelgeuseFragmentShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vPos;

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
      mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }
  float fbm(vec3 p) {
    float v = 0.0; float a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.05; a *= 0.5; }
    return v;
  }

  void main() {
    vec3 n = normalize(vPos);
    float cells = fbm(n * 3.8 + vec3(uTime * 0.15, -uTime * 0.12, uTime * 0.1));
    float hotSpots = smoothstep(0.42, 0.82, cells);
    vec3 darkRed = vec3(0.48, 0.06, 0.02);
    vec3 orangeRed = vec3(0.95, 0.28, 0.06);
    vec3 brightGold = vec3(1.0, 0.78, 0.36);

    vec3 col = mix(darkRed, orangeRed, smoothstep(0.18, 0.6, cells));
    col = mix(col, brightGold, hotSpots * 0.85);
    gl_FragColor = vec4(col * 1.35, 1.0);
  }
`;

/** 1. 比邻星真实“三体”三星系统（半人马座 α A / α B 互绕 + 红矮星比邻星 + 宜居行星比邻星 b） */
const ProximaTripleSystem: React.FC<{
  position: [number, number, number];
  showLabel: boolean;
  isSelected: boolean;
  onSelect: () => void;
}> = ({ position, showLabel, isSelected, onSelect }) => {
  const starARef = useRef<THREE.Mesh>(null);
  const starBRef = useRef<THREE.Mesh>(null);
  const proximaRef = useRef<THREE.Group>(null);
  const planetBRef = useRef<THREE.Mesh>(null);
  const tRef = useRef(0);

  useFrame((_, delta) => {
    tRef.current += Math.min(delta, 0.05);
    const t = tRef.current;
    // α A 与 α B 跳双星华尔兹
    if (starARef.current && starBRef.current) {
      starARef.current.position.set(Math.cos(t * 0.7) * 2.4, Math.sin(t * 0.7) * 0.3, Math.sin(t * 0.7) * 2.4);
      starBRef.current.position.set(-Math.cos(t * 0.7) * 2.9, -Math.sin(t * 0.7) * 0.3, -Math.sin(t * 0.7) * 2.9);
    }
    // 红矮星比邻星在外侧大圆轨道伴飞
    if (proximaRef.current) {
      proximaRef.current.position.set(Math.cos(t * 0.22 + 1.4) * 7.8, Math.sin(t * 0.22) * 1.2, Math.sin(t * 0.22 + 1.4) * 7.8);
    }
    if (planetBRef.current) {
      planetBRef.current.position.set(Math.cos(t * 2.2) * 1.65, 0, Math.sin(t * 2.2) * 1.65);
    }
  });

  return (
    <group position={position}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <sphereGeometry args={[8.5, 16, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* α A 亮黄白恒星 */}
      <mesh ref={starARef}>
        <sphereGeometry args={[1.45, 24, 24]} />
        <meshBasicMaterial color="#fef08a" toneMapped={false} />
      </mesh>
      {/* α B 暖橙恒星 */}
      <mesh ref={starBRef}>
        <sphereGeometry args={[1.15, 24, 24]} />
        <meshBasicMaterial color="#fb923c" toneMapped={false} />
      </mesh>

      {/* 红矮星比邻星 + 绿色宜居带光环 + 行星比邻星 b */}
      <group ref={proximaRef}>
        <mesh>
          <sphereGeometry args={[0.62, 20, 20]} />
          <meshBasicMaterial color="#ef4444" toneMapped={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.35, 1.95, 48]} />
          <meshBasicMaterial color="#34d399" transparent opacity={0.28} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh ref={planetBRef}>
          <sphereGeometry args={[0.24, 16, 16]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.65} />
        </mesh>
      </group>

      {/* 外轨道虚线环 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[7.74, 7.84, 72]} />
        <meshBasicMaterial color="#fb923c" transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>

      {showLabel && (
        <Html position={[0, 5.2, 0]} center distanceFactor={55}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap border cursor-pointer transition-all ${
              isSelected
                ? 'bg-orange-500/85 border-white text-white shadow-lg'
                : 'bg-slate-950/80 border-orange-400/60 text-orange-100 hover:bg-orange-500/40'
            }`}
          >
            ☀️ 比邻星三星系统（4.24光年）
          </button>
        </Html>
      )}
    </group>
  );
};

/** 2. TRAPPIST-1 七大类地行星与绿色宜居带奇迹 */
const TRAPPIST1_PLANETS = [
  { r: 0.2, orbit: 2.0, speed: 2.6, color: '#f97316', habitable: false },
  { r: 0.22, orbit: 2.7, speed: 2.0, color: '#fbbf24', habitable: false },
  { r: 0.2, orbit: 3.5, speed: 1.55, color: '#60a5fa', habitable: false },
  { r: 0.24, orbit: 4.4, speed: 1.2, color: '#34d399', habitable: true },
  { r: 0.25, orbit: 5.3, speed: 0.92, color: '#2dd4bf', habitable: true },
  { r: 0.27, orbit: 6.3, speed: 0.72, color: '#38bdf8', habitable: true },
  { r: 0.2, orbit: 7.4, speed: 0.54, color: '#cbd5e1', habitable: false },
];

const TrappistSystem: React.FC<{
  position: [number, number, number];
  showLabel: boolean;
  isSelected: boolean;
  onSelect: () => void;
}> = ({ position, showLabel, isSelected, onSelect }) => {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const anglesRef = useRef<number[]>(TRAPPIST1_PLANETS.map((_, i) => i * 0.95));

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    TRAPPIST1_PLANETS.forEach((p, idx) => {
      anglesRef.current[idx] += p.speed * dt;
      const m = refs.current[idx];
      if (m) {
        const a = anglesRef.current[idx];
        m.position.set(Math.cos(a) * p.orbit, 0, Math.sin(a) * p.orbit);
      }
    });
  });

  return (
    <group position={position} rotation={[0.25, 0, -0.15]}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <sphereGeometry args={[8.2, 16, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* 超冷迷你红矮星 */}
      <mesh>
        <sphereGeometry args={[1.05, 24, 24]} />
        <meshBasicMaterial color="#dc2626" toneMapped={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[1.45, 20, 20]} />
        <meshBasicMaterial color="#f87171" transparent opacity={0.28} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>

      {/* 醒目绿色“宜居带”光带（e, f, g 三星所在） */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[4.05, 6.75, 64]} />
        <meshBasicMaterial
          color="#10b981"
          transparent
          opacity={0.22}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* 7 颗轨道与类地行星 */}
      {TRAPPIST1_PLANETS.map((p, idx) => (
        <group key={idx}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[p.orbit - 0.02, p.orbit + 0.02, 56]} />
            <meshBasicMaterial
              color={p.habitable ? '#34d399' : '#64748b'}
              transparent
              opacity={p.habitable ? 0.45 : 0.22}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh
            ref={(el) => {
              refs.current[idx] = el;
            }}
          >
            <sphereGeometry args={[p.r, 16, 16]} />
            <meshStandardMaterial color={p.color} roughness={0.6} emissive={p.habitable ? '#065f46' : '#000000'} emissiveIntensity={0.45} />
          </mesh>
        </group>
      ))}

      {showLabel && (
        <Html position={[0, 4.8, 0]} center distanceFactor={55}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap border cursor-pointer transition-all ${
              isSelected
                ? 'bg-emerald-500/85 border-white text-white shadow-lg'
                : 'bg-slate-950/80 border-emerald-400/60 text-emerald-100 hover:bg-emerald-500/40'
            }`}
          >
            🌍 TRAPPIST-1 七星宜居带（40光年）
          </button>
        </Html>
      )}
    </group>
  );
};

/** 3. 沸腾红超巨星参宿四 + 真实比例参照微粒太阳 */
const BetelgeuseGiant: React.FC<{
  position: [number, number, number];
  showLabel: boolean;
  isSelected: boolean;
  onSelect: () => void;
}> = ({ position, showLabel, isSelected, onSelect }) => {
  const { sphereSegments } = getDeviceQualityProfile();
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);

  useFrame((_, delta) => {
    if (matRef.current) {
      matRef.current.uniforms.uTime.value += Math.min(delta, 0.05);
    }
  });

  return (
    <group position={position}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <sphereGeometry args={[6.8, sphereSegments, sphereSegments]} />
        <shaderMaterial
          ref={matRef}
          vertexShader={betelgeuseVertexShader}
          fragmentShader={betelgeuseFragmentShader}
          uniforms={uniforms}
          toneMapped={false}
        />
      </mesh>
      {/* 外层炽热尘埃晕 */}
      <mesh>
        <sphereGeometry args={[8.4, 24, 24]} />
        <meshBasicMaterial
          color="#ef4444"
          transparent
          opacity={0.16}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* 参照对比：如果参宿四这么大，我们的太阳连这颗小小金点都不到！ */}
      <group position={[9.2, -4.5, 2]}>
        <mesh>
          <sphereGeometry args={[0.16, 12, 12]} />
          <meshBasicMaterial color="#fef08a" toneMapped={false} />
        </mesh>
        {showLabel && (
          <Html position={[0, -0.8, 0]} center distanceFactor={45}>
            <div className="px-2 py-0.5 rounded-full bg-amber-950/90 border border-amber-400/70 text-[10px] font-bold text-amber-200 whitespace-nowrap">
              ← 对比：我们的太阳（放大10倍才看得见！）
            </div>
          </Html>
        )}
      </group>

      {showLabel && (
        <Html position={[0, 8.6, 0]} center distanceFactor={60}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap border cursor-pointer transition-all ${
              isSelected
                ? 'bg-rose-500/85 border-white text-white shadow-lg'
                : 'bg-slate-950/80 border-rose-400/60 text-rose-100 hover:bg-rose-500/40'
            }`}
          >
            🔥 参宿四红超巨星（直径 760 倍太阳！）
          </button>
        </Html>
      )}
    </group>
  );
};

export const NearbyStarsScene: React.FC<NearbyStarsSceneProps> = ({
  galaxyState,
  selectedBodyId,
  onSelectBody,
  bodyPositionsRef,
}) => {
  useEffect(() => {
    (['proxima_centauri', 'trappist1', 'betelgeuse'] as DeepSpaceBodyId[]).forEach((id) => {
      const p = DEEP_SPACE_MAP[id].position;
      bodyPositionsRef.current[id] = new THREE.Vector3(p[0], p[1], p[2]);
    });
  }, [bodyPositionsRef]);

  return (
    <group>
      <pointLight position={[-20, 4, 8]} intensity={2.2} distance={30} color="#fed7aa" />
      <pointLight position={[22, 0, -2]} intensity={2.2} distance={30} color="#fca5a5" />

      <ProximaTripleSystem
        position={DEEP_SPACE_MAP.proxima_centauri.position}
        showLabel={galaxyState.showLabels}
        isSelected={selectedBodyId === 'proxima_centauri'}
        onSelect={() => onSelectBody('proxima_centauri')}
      />
      <TrappistSystem
        position={DEEP_SPACE_MAP.trappist1.position}
        showLabel={galaxyState.showLabels}
        isSelected={selectedBodyId === 'trappist1'}
        onSelect={() => onSelectBody('trappist1')}
      />
      <BetelgeuseGiant
        position={DEEP_SPACE_MAP.betelgeuse.position}
        showLabel={galaxyState.showLabels}
        isSelected={selectedBodyId === 'betelgeuse'}
        onSelect={() => onSelectBody('betelgeuse')}
      />
    </group>
  );
};
