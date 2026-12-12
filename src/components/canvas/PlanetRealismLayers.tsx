import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { getDeviceQualityProfile } from '../../utils/device';

/** 将经纬度转换为球面 3D 局部坐标 */
function latLonToVec3(latDeg: number, lonDeg: number, radius: number): [number, number, number] {
  const phi = ((90 - latDeg) * Math.PI) / 180;
  const theta = ((lonDeg + 180) * Math.PI) / 180;
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const y = radius * Math.cos(phi);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return [x, y, z];
}

/**
 * 1. 火星全球动态沙尘暴气旋 + 3D 立体奥林帕斯山火山锥 + 毅力号/祝融号地标
 */
const marsStormVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const marsStormFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float fbm(vec2 p) {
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
    vec3 N = normalize(vNormal);
    vec3 L = normalize(-vWorldPos);
    float dayMask = smoothstep(-0.2, 0.45, dot(N, L));

    // 高速席卷火星赤道与中纬度的旋转铁锈尘暴丝带
    vec2 uv = vUv;
    float swirl = fbm(vec2(uv.x * 10.0 - uTime * 0.32, uv.y * 5.0 + sin(uv.x * 6.28 + uTime * 0.2) * 0.35));
    float streaks = fbm(vec2(uv.x * 22.0 - uTime * 0.65, uv.y * 10.0));
    float dust = smoothstep(0.32, 0.78, swirl * 0.68 + streaks * 0.42);

    // 极地稍微稀疏，中低纬沙尘暴最狂烈
    float latBand = 1.0 - pow(abs(uv.y - 0.5) * 1.9, 2.2);
    float alpha = dust * clamp(latBand, 0.15, 1.0) * uIntensity * (0.22 + 0.78 * dayMask);

    vec3 dustCol = mix(vec3(0.82, 0.34, 0.14), vec3(0.98, 0.64, 0.34), streaks);
    gl_FragColor = vec4(dustCol, clamp(alpha, 0.0, 0.84));
  }
`;

export const MarsFeaturesLayer: React.FC<{
  radius: number;
  dustStormActive: boolean;
  showLandmarks: boolean;
  isSelected: boolean;
  isPaused: boolean;
}> = ({ radius, dustStormActive, showLandmarks, isSelected, isPaused }) => {
  const stormMatRef = useRef<THREE.ShaderMaterial>(null);

  const stormUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uIntensity: { value: dustStormActive ? 0.85 : 0.0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // 火星真实经纬度立体坐标：奥林帕斯山 (18.6°N, -133.8°E)、水手峡谷 (-13°N, -60°E)、杰泽罗古湖床 (18.4°N, 77.5°E)
  const olympusPos = useMemo(() => new THREE.Vector3(...latLonToVec3(18.6, -133.8, radius * 1.005)), [radius]);
  const olympusQuat = useMemo(() => {
    const q = new THREE.Quaternion();
    q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), olympusPos.clone().normalize());
    return q;
  }, [olympusPos]);

  const vallesPos = useMemo(() => latLonToVec3(-13, -60, radius * 1.04), [radius]);
  const jezeroPos = useMemo(() => latLonToVec3(18.4, 77.5, radius * 1.04), [radius]);

  useFrame((_, delta) => {
    if (!stormMatRef.current) return;
    if (!isPaused) {
      stormMatRef.current.uniforms.uTime.value += Math.min(delta, 0.05);
    }
    const target = dustStormActive ? 0.85 : 0.0;
    stormMatRef.current.uniforms.uIntensity.value = THREE.MathUtils.lerp(
      stormMatRef.current.uniforms.uIntensity.value,
      target,
      0.08,
    );
  });

  return (
    <group>
      {/* 立体 3D 奥林帕斯山超级盾状火山锥 + 火山口微光 */}
      <group position={olympusPos} quaternion={olympusQuat}>
        <mesh position={[0, 0.032, 0]}>
          <coneGeometry args={[radius * 0.17, radius * 0.13, 18]} />
          <meshStandardMaterial color="#b45309" roughness={0.92} metalness={0.05} />
        </mesh>
        <mesh position={[0, 0.085, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.012, 0.035, 16]} />
          <meshBasicMaterial color="#fb923c" transparent opacity={0.75} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* 火星动态全球沙尘暴气旋层 */}
      <mesh>
        <sphereGeometry args={[radius * 1.032, 36, 36]} />
        <shaderMaterial
          ref={stormMatRef}
          vertexShader={marsStormVertexShader}
          fragmentShader={marsStormFragmentShader}
          uniforms={stormUniforms}
          transparent
          depthWrite={false}
        />
      </mesh>

      {/* 选中火星且开启地标时展示真实地质奇观与火星车着陆点 */}
      {isSelected && showLandmarks && (
        <>
          <Html position={olympusPos.clone().multiplyScalar(1.12)} center>
            <div className="pointer-events-none px-1.5 py-0.5 rounded-full bg-orange-950/90 border border-orange-400/80 text-[10px] font-bold text-orange-200 whitespace-nowrap shadow">
              🌋 奥林帕斯山 (22km)
            </div>
          </Html>
          <Html position={vallesPos} center>
            <div className="pointer-events-none px-1.5 py-0.5 rounded-full bg-amber-950/90 border border-amber-400/75 text-[10px] font-bold text-amber-200 whitespace-nowrap shadow">
              🏜️ 水手号大峡谷
            </div>
          </Html>
          <Html position={jezeroPos} center>
            <div className="pointer-events-none px-1.5 py-0.5 rounded-full bg-sky-950/90 border border-sky-400/80 text-[10px] font-bold text-sky-200 whitespace-nowrap shadow">
              🤖 毅力号 · 杰泽罗古湖
            </div>
          </Html>
        </>
      )}
    </group>
  );
};

/**
 * 2. 地球南北极动态极光幕帘 (Aurora Shader) + 绕轨国际空间站 ISS
 */
const auroraVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const auroraFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uBoost;
  varying vec2 vUv;

  void main() {
    float wave1 = sin(vUv.x * 18.85 + uTime * 1.6) * 0.5 + 0.5;
    float wave2 = sin(vUv.x * 37.7 - uTime * 2.3) * 0.5 + 0.5;
    float curtain = (0.35 + 0.65 * wave1 * wave2);
    float verticalFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.15, vUv.y);

    vec3 greenCol = vec3(0.15, 0.96, 0.58);
    vec3 purpleCol = vec3(0.62, 0.32, 0.98);
    vec3 col = mix(greenCol, purpleCol, smoothstep(0.45, 0.95, vUv.y));

    float alpha = curtain * verticalFade * (0.48 + uBoost * 0.52);
    gl_FragColor = vec4(col * (1.1 + uBoost * 0.95), clamp(alpha, 0.0, 0.92));
  }
`;

export const EarthFeaturesLayer: React.FC<{
  radius: number;
  solarFlareActive: boolean;
  showLandmarks: boolean;
  isSelected: boolean;
  isPaused: boolean;
}> = ({ radius, solarFlareActive, showLandmarks, isSelected, isPaused }) => {
  const northRef = useRef<THREE.ShaderMaterial>(null);
  const southRef = useRef<THREE.ShaderMaterial>(null);
  const issGroupRef = useRef<THREE.Group>(null);
  const issAngleRef = useRef(0.6);

  const uniformsN = useMemo(() => ({ uTime: { value: 0 }, uBoost: { value: 0 } }), []);
  const uniformsS = useMemo(() => ({ uTime: { value: 2.1 }, uBoost: { value: 0 } }), []);

  useFrame((_, delta) => {
    const dt = isPaused ? 0 : Math.min(delta, 0.05);
    const targetBoost = solarFlareActive ? 1.0 : 0.0;
    if (northRef.current) {
      northRef.current.uniforms.uTime.value += dt;
      northRef.current.uniforms.uBoost.value = THREE.MathUtils.lerp(
        northRef.current.uniforms.uBoost.value,
        targetBoost,
        0.08,
      );
    }
    if (southRef.current) {
      southRef.current.uniforms.uTime.value += dt * 1.1;
      southRef.current.uniforms.uBoost.value = THREE.MathUtils.lerp(
        southRef.current.uniforms.uBoost.value,
        targetBoost,
        0.08,
      );
    }
    if (issGroupRef.current) {
      issAngleRef.current += dt * 0.72;
      const r = radius * 1.28;
      const a = issAngleRef.current;
      issGroupRef.current.position.set(
        Math.cos(a) * r,
        Math.sin(a) * r * 0.52,
        Math.sin(a) * r * 0.85,
      );
      issGroupRef.current.lookAt(0, 0, 0);
    }
  });

  return (
    <group>
      {/* 北极光光帘 */}
      <mesh position={[0, radius * 0.95, 0]}>
        <cylinderGeometry args={[radius * 0.34, radius * 0.28, radius * 0.22, 36, 1, true]} />
        <shaderMaterial
          ref={northRef}
          vertexShader={auroraVertexShader}
          fragmentShader={auroraFragmentShader}
          uniforms={uniformsN}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>

      {/* 南极光光帘 */}
      <mesh position={[0, -radius * 0.95, 0]} rotation={[Math.PI, 0, 0]}>
        <cylinderGeometry args={[radius * 0.34, radius * 0.28, radius * 0.22, 36, 1, true]} />
        <shaderMaterial
          ref={southRef}
          vertexShader={auroraVertexShader}
          fragmentShader={auroraFragmentShader}
          uniforms={uniformsS}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>

      {/* 绕地飞行的国际空间站 ISS 微型模型 */}
      <group ref={issGroupRef}>
        <mesh>
          <boxGeometry args={[0.045, 0.03, 0.14]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.7} roughness={0.25} />
        </mesh>
        <mesh position={[-0.12, 0, 0]}>
          <boxGeometry args={[0.16, 0.008, 0.055]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.85} roughness={0.2} emissive="#78350f" emissiveIntensity={0.35} />
        </mesh>
        <mesh position={[0.12, 0, 0]}>
          <boxGeometry args={[0.16, 0.008, 0.055]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.85} roughness={0.2} emissive="#78350f" emissiveIntensity={0.35} />
        </mesh>
        {isSelected && showLandmarks && (
          <Html position={[0, 0.16, 0]} center>
            <div className="pointer-events-none px-1.5 py-0.5 rounded-full bg-sky-950/90 border border-sky-400/80 text-[10px] font-bold text-sky-200 whitespace-nowrap shadow">
              🛰️ 国际空间站 ISS
            </div>
          </Html>
        )}
      </group>
    </group>
  );
};

/**
 * 3. 金星硫酸云闪电 + 一键“雷达剥云透视熔岩火山”着色器
 */
const venusLavaFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uRadarReveal;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0; float a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.2; a *= 0.5; }
    return v;
  }

  void main() {
    float n = fbm(vUv * 12.0 + vec2(uTime * 0.04, 0.0));
    float cracks = smoothstep(0.62, 0.82, n);
    float pulse = 0.72 + 0.28 * sin(uTime * 2.4 + n * 10.0);

    vec3 darkBasalt = vec3(0.24, 0.09, 0.05);
    vec3 hotLava = vec3(1.0, 0.42, 0.06) * pulse * 1.45;
    vec3 col = mix(darkBasalt, hotLava, cracks);

    // 雷达扫描青蓝网格线
    float grid = smoothstep(0.95, 1.0, abs(sin(vUv.y * 48.0 - uTime * 2.0)));
    col += vec3(0.15, 0.85, 1.0) * grid * 0.35;

    gl_FragColor = vec4(col, uRadarReveal * 0.92);
  }
`;

export const VenusFeaturesLayer: React.FC<{
  radius: number;
  radarView: boolean;
  isPaused: boolean;
  showLandmarks: boolean;
  isSelected: boolean;
}> = ({ radius, radarView, isPaused, showLandmarks, isSelected }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uRadarReveal: { value: 0 } }), []);

  useFrame((_, delta) => {
    if (!matRef.current) return;
    if (!isPaused) matRef.current.uniforms.uTime.value += Math.min(delta, 0.05);
    matRef.current.uniforms.uRadarReveal.value = THREE.MathUtils.lerp(
      matRef.current.uniforms.uRadarReveal.value,
      radarView ? 1.0 : 0.0,
      0.1,
    );
  });

  return (
    <group>
      <mesh>
        <sphereGeometry args={[radius * 1.018, 32, 32]} />
        <shaderMaterial
          ref={matRef}
          vertexShader={marsStormVertexShader}
          fragmentShader={venusLavaFragmentShader}
          uniforms={uniforms}
          transparent
          depthWrite={false}
        />
      </mesh>
      {isSelected && showLandmarks && radarView && (
        <Html position={[0, radius * 1.15, 0]} center>
          <div className="pointer-events-none px-1.5 py-0.5 rounded-full bg-rose-950/90 border border-rose-400/80 text-[10px] font-bold text-rose-200 whitespace-nowrap shadow">
            🌋 雷达透视：马特蒙斯活火山熔岩平原 (465°C)
          </div>
        </Html>
      )}
    </group>
  );
};

/**
 * 4. 土星 3D 悬浮碎冰颗粒光环带 + 北极正六边形风暴 + 土卫二冰喷泉
 */
export const SaturnFeaturesLayer: React.FC<{
  radius: number;
  ringInner: number;
  ringOuter: number;
  timeScale: number;
  isPaused: boolean;
}> = ({ radius, ringInner, ringOuter, timeScale, isPaused }) => {
  const { isTouchDevice } = getDeviceQualityProfile();
  const icePointsRef = useRef<THREE.Points>(null);
  const enceladusRef = useRef<THREE.Group>(null);
  const encAngleRef = useRef(1.2);

  const iceGeo = useMemo(() => {
    const count = isTouchDevice ? 700 : 1500;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c1 = new THREE.Color('#fef3c7');
    const c2 = new THREE.Color('#e0f2fe');
    const c3 = new THREE.Color('#d6b98c');
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      let t = Math.random();
      // 卡西尼环缝空隙 (0.60 ~ 0.66)
      if (t > 0.6 && t < 0.66) t += 0.08;
      const r = ringInner + Math.min(t, 0.99) * (ringOuter - ringInner);
      const a = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 0.07;
      positions[i * 3 + 2] = Math.sin(a) * r;

      tmp.copy(i % 3 === 0 ? c1 : i % 3 === 1 ? c2 : c3);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, [isTouchDevice, ringInner, ringOuter]);

  useEffect(() => () => iceGeo.dispose(), [iceGeo]);

  useFrame((_, delta) => {
    if (isPaused) return;
    const dt = Math.min(delta, 0.05) * Math.min(timeScale, 4);
    if (icePointsRef.current) {
      icePointsRef.current.rotation.y += dt * 0.22;
    }
    if (enceladusRef.current) {
      encAngleRef.current += dt * 0.95;
      const r = ringOuter + 0.62;
      enceladusRef.current.position.set(
        Math.cos(encAngleRef.current) * r,
        0.04,
        Math.sin(encAngleRef.current) * r,
      );
    }
  });

  return (
    <group>
      {/* 3D 悬浮碎冰颗粒带 */}
      <points ref={icePointsRef} geometry={iceGeo}>
        <pointsMaterial
          size={0.075}
          vertexColors
          transparent
          opacity={0.78}
          depthWrite={false}
        />
      </points>

      {/* 土星北极真实正六边形风暴 */}
      <mesh position={[0, radius * 0.985, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[radius * 0.14, radius * 0.34, 6]} />
        <meshBasicMaterial
          color="#38bdf8"
          transparent
          opacity={0.45}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* 土卫二（Enceladus）+ 南极冰水喷泉羽流 */}
      <group ref={enceladusRef}>
        <mesh>
          <sphereGeometry args={[0.13, 16, 16]} />
          <meshStandardMaterial color="#f0f9ff" roughness={0.45} metalness={0.1} />
        </mesh>
        <mesh position={[0, -0.22, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.09, 0.26, 12, 1, true]} />
          <meshBasicMaterial
            color="#7dd3fc"
            transparent
            opacity={0.48}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>
    </group>
  );
};

/**
 * 5. 月球真实人类登月里程碑标旗（阿波罗 11 号 + 嫦娥四号月背 + 嫦娥六号）
 */
export const MoonLandmarksLayer: React.FC<{
  radius: number;
  showLandmarks: boolean;
  isSelected: boolean;
}> = ({ radius, showLandmarks, isSelected }) => {
  const apolloPos = useMemo(() => latLonToVec3(0.7, 23.5, radius * 1.15), [radius]);
  const change4Pos = useMemo(() => latLonToVec3(-45.5, 177.6, radius * 1.15), [radius]);

  if (!isSelected || !showLandmarks) return null;
  return (
    <group>
      <Html position={apolloPos} center>
        <div className="pointer-events-none px-1.5 py-0.5 rounded-full bg-amber-950/90 border border-amber-400/80 text-[10px] font-bold text-amber-200 whitespace-nowrap shadow">
          🚩 阿波罗 11 号 · 静海基地
        </div>
      </Html>
      <Html position={change4Pos} center>
        <div className="pointer-events-none px-1.5 py-0.5 rounded-full bg-cyan-950/90 border border-cyan-400/80 text-[10px] font-bold text-cyan-200 whitespace-nowrap shadow">
          🛰️ 嫦娥四号 · 月背南极盆地
        </div>
      </Html>
    </group>
  );
};

/**
 * 6. 太阳日冕物质抛射风暴波（CME）：开启太阳风暴时扫过内太阳系并点亮地球极光
 */
export const SolarCMEWave: React.FC<{ active: boolean; isPaused: boolean }> = ({
  active,
  isPaused,
}) => {
  const waveRef = useRef<THREE.Mesh>(null);
  const progressRef = useRef(0);

  useFrame((_, delta) => {
    if (!waveRef.current) return;
    if (!active) {
      waveRef.current.visible = false;
      progressRef.current = 0;
      return;
    }
    waveRef.current.visible = true;
    if (!isPaused) {
      progressRef.current = (progressRef.current + Math.min(delta, 0.05) * 0.35) % 1;
    }
    const s = 3.8 + progressRef.current * 24;
    waveRef.current.scale.setScalar(s);
    const mat = waveRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = Math.sin(progressRef.current * Math.PI) * 0.28;
  });

  return (
    <mesh ref={waveRef} visible={false} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[1, 0.045, 12, 64]} />
      <meshBasicMaterial
        color="#fbbf24"
        transparent
        opacity={0.22}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
};

/**
 * 7. 旅行者 1 号深空探测器 3D 模型（白色高增益天线 + 金唱片 + 核电池吊杆）
 */
export const VoyagerProbeMesh: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ref.current) {
      ref.current.rotation.y += Math.min(delta, 0.05) * 0.35;
    }
  });

  return (
    <group
      ref={ref}
      scale={1.15}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* 隐形点击热区，方便 iPad 手指精准点中 */}
      <mesh>
        <sphereGeometry args={[1.1, 12, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {/* 标志性白色高增益抛物面天线 */}
      <mesh position={[0, 0.25, 0]}>
        <coneGeometry args={[0.58, 0.26, 20, 1, true]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.35} metalness={0.2} side={THREE.DoubleSide} />
      </mesh>
      {/* 十边形主机舱 */}
      <mesh position={[0, -0.02, 0]}>
        <cylinderGeometry args={[0.26, 0.28, 0.24, 10]} />
        <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.7} />
      </mesh>
      {/* 地球黄金唱片（Golden Record） */}
      <mesh position={[0.28, -0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.12, 0.12, 0.025, 20]} />
        <meshStandardMaterial
          color="#facc15"
          emissive="#f59e0b"
          emissiveIntensity={0.7}
          metalness={0.95}
          roughness={0.15}
        />
      </mesh>
      {/* 磁强计细长吊杆 */}
      <mesh position={[-0.7, -0.1, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.02, 0.02, 1.3, 8]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.3} />
      </mesh>
      {/* 核电池 RTG 吊臂 */}
      <mesh position={[0, -0.45, 0.45]} rotation={[0.7, 0, 0]}>
        <cylinderGeometry args={[0.055, 0.055, 0.65, 10]} />
        <meshStandardMaterial color="#475569" emissive="#ea580c" emissiveIntensity={0.35} />
      </mesh>
    </group>
  );
};
