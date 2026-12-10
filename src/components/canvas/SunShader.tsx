import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getDeviceQualityProfile } from '../../utils/device';

interface SunShaderProps {
  radius: number;
  solarMassMultiplier: number;
  timeScale: number;
  isPaused: boolean;
  onSelect: () => void;
}

/**
 * NASA SDO 级太阳光球层 GLSL 着色器：
 * - 3D Simplex 噪声 + 双重域扭曲（Domain Warping）模拟翻涌的对流等离子体
 * - 高频米粒组织（Solar Granulation）+ 磁黑子（Sunspots）+ 亮光斑（Faculae）
 * - 物理临边昏暗（Limb Darkening）+ 炽热色球层边缘火环
 */
const sunVertexShader = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vLocalPos;
  varying vec3 vViewDir;

  void main() {
    vLocalPos = normalize(position);
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const sunFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uMassFactor;

  varying vec3 vNormal;
  varying vec3 vLocalPos;
  varying vec3 vViewDir;

  // 经典 Ashima 3D Simplex Noise，零网格伪影，丝滑呈现日面等离子体流体
  vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod(i, 289.0);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 1.0 / 7.0;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  float fbm(vec3 p) {
    float val = 0.0;
    float amp = 0.5;
    float freq = 1.0;
    for (int i = 0; i < 4; i++) {
      val += amp * snoise(p * freq);
      freq *= 2.15;
      amp *= 0.48;
    }
    return val;
  }

  // 锐利脊状米粒对流噪声（还原太阳表面蜂窝沸腾感）
  float ridgedGranules(vec3 p) {
    float n1 = 1.0 - abs(snoise(p));
    float n2 = 1.0 - abs(snoise(p * 2.1 + 3.7));
    return n1 * n1 * 0.65 + n2 * n2 * 0.35;
  }

  void main() {
    vec3 p = normalize(vLocalPos);
    float t = uTime * 0.16;

    // 1. 域扭曲流体对流
    vec3 q = vec3(
      fbm(p * 2.6 + vec3(t, -t * 0.5, 0.0)),
      fbm(p * 2.6 + vec3(-t * 0.4, t * 0.7, 2.3)),
      fbm(p * 2.6 + vec3(1.7, -t * 0.6, t * 0.8))
    );
    float convection = fbm(p * 4.2 + q * 1.45 + vec3(0.0, t * 0.45, -t * 0.35));

    // 2. 高频日面米粒组织
    float granules = ridgedGranules(p * 11.5 + q * 0.85 + vec3(t * 0.3, -t * 0.2, t * 0.25));

    // 3. 磁黑子群（主要集中在太阳中低纬度活跃带）
    float activeBand = exp(-pow(p.y * 2.4, 2.0));
    float spotNoise = snoise(p * 3.1 + q * 0.55 + vec3(t * 0.08, 0.0, -t * 0.06));
    float sunspot = smoothstep(-0.46, -0.76, spotNoise) * activeBand;

    // 4. 炽热亮磁斑与耀斑丝
    float faculae = smoothstep(0.58, 0.92, granules) * smoothstep(0.05, 0.55, convection);

    float heat = clamp(0.48 + convection * 0.32 + granules * 0.34 + faculae * 0.35 - sunspot * 0.82, 0.0, 1.25);

    // 随太阳质量变化的光谱色温：低质量红矮星橙红 -> 标准 G2V 金白 -> 超大质量 O/B 型炽蓝白
    float hot = clamp((uMassFactor - 1.0) * 0.52, 0.0, 1.0);
    float cool = clamp((1.0 - uMassFactor) * 0.95, 0.0, 1.0);

    vec3 umbraCol = mix(vec3(0.24, 0.04, 0.005), vec3(0.14, 0.015, 0.005), cool);
    vec3 deepOrange = mix(vec3(0.95, 0.24, 0.02), vec3(0.75, 0.14, 0.01), cool);
    vec3 midGold = mix(vec3(1.0, 0.62, 0.10), vec3(1.0, 0.82, 0.42), hot);
    vec3 hotCore = mix(vec3(1.0, 0.96, 0.82), vec3(0.84, 0.95, 1.0), hot);

    vec3 col = mix(umbraCol, deepOrange, smoothstep(0.04, 0.34, heat));
    col = mix(col, midGold, smoothstep(0.32, 0.68, heat));
    col = mix(col, hotCore, smoothstep(0.66, 1.05, heat));

    // 物理临边昏暗（中心偏炽白、边缘过渡到浓烈火焰红橙）+ 色球层亮边
    float ndotv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
    float limbDarkening = mix(0.62, 1.12, pow(ndotv, 0.45));
    col *= limbDarkening;

    float chromoRim = pow(1.0 - ndotv, 3.6);
    vec3 rimCol = mix(vec3(1.0, 0.38, 0.05), vec3(0.55, 0.86, 1.0), hot);
    col += rimCol * chromoRim * (1.35 + granules * 0.75);

    float brightness = mix(1.22, 1.62, hot) - cool * 0.22;
    gl_FragColor = vec4(col * brightness, 1.0);
  }
`;

/**
 * 面向摄像机的柔和体积日冕与流光射线（消除硬边球壳感，呈现电影级星芒辉光）
 */
const coronaBillboardVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const coronaBillboardFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uMassFactor;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);

    // 细腻旋转的日冕流光射线（Solar Streamers）
    float rays1 = 0.5 + 0.5 * sin(angle * 7.0 + uTime * 0.35 + sin(angle * 3.0 - uTime * 0.2));
    float rays2 = 0.5 + 0.5 * cos(angle * 13.0 - uTime * 0.45);
    float streamers = 0.78 + 0.22 * (rays1 * 0.65 + rays2 * 0.35);

    // 柔和指数级辐射衰减，完全平滑融入深空且不过度遮挡内侧水星与金星
    float innerHalo = exp(-max(0.0, r - 0.30) * 6.0);
    float outerCorona = exp(-r * 3.0) * 0.48 * streamers;
    float edgeFade = smoothstep(1.0, 0.62, r);

    float hot = clamp((uMassFactor - 1.0) * 0.52, 0.0, 1.0);
    float cool = clamp((1.0 - uMassFactor) * 0.9, 0.0, 1.0);

    vec3 innerCol = mix(vec3(1.0, 0.74, 0.28), vec3(0.75, 0.92, 1.0), hot);
    vec3 outerCol = mix(vec3(1.0, 0.34, 0.04), vec3(0.32, 0.68, 1.0), hot);
    outerCol = mix(outerCol, vec3(0.85, 0.2, 0.02), cool);

    vec3 col = mix(outerCol, innerCol, smoothstep(0.62, 0.28, r));
    float alpha = (innerHalo * 0.62 + outerCorona * 0.58) * edgeFade;

    gl_FragColor = vec4(col * 1.35, alpha);
  }
`;

/**
 * 3D 日珥磁弧着色器（炽热等离子体沿磁力线流动）
 */
const prominenceVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const prominenceFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uMassFactor;
  varying vec2 vUv;

  void main() {
    // 沿磁弧流动的脉冲等离子体
    float archMask = sin(vUv.x * 3.14159265);
    float flow = 0.55 + 0.45 * sin(vUv.x * 16.0 - uTime * 2.4 + uPhase);
    float pulse = 0.7 + 0.3 * sin(uTime * 1.1 + uPhase * 2.3);
    float radial = sin(vUv.y * 3.14159265);

    float hot = clamp((uMassFactor - 1.0) * 0.52, 0.0, 1.0);
    vec3 col = mix(vec3(1.0, 0.36, 0.05), vec3(0.58, 0.86, 1.0), hot);
    col = mix(col, vec3(1.0, 0.85, 0.45), flow * 0.45);

    float alpha = pow(archMask, 0.7) * radial * flow * pulse * 0.72;
    gl_FragColor = vec4(col * 1.75, alpha);
  }
`;

interface ProminenceLoopData {
  geometry: THREE.TubeGeometry;
  phase: number;
}

export const SunShader: React.FC<SunShaderProps> = ({
  radius,
  solarMassMultiplier,
  timeScale,
  isPaused,
  onSelect,
}) => {
  const { prominenceCount } = getDeviceQualityProfile();
  const groupRef = useRef<THREE.Group>(null);
  const coronaRef = useRef<THREE.Mesh>(null);
  const simTimeRef = useRef(0);
  const { camera } = useThree();

  const sunUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uMassFactor: { value: 1 },
    }),
    [],
  );

  const coronaUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uMassFactor: { value: 1 },
    }),
    [],
  );

  // 生成环绕太阳活跃纬度带的 3D 磁弧日珥几何体
  const prominences = useMemo<ProminenceLoopData[]>(() => {
    const loops: ProminenceLoopData[] = [];
    for (let i = 0; i < prominenceCount; i++) {
      const lon = (i / prominenceCount) * Math.PI * 2 + (i % 2) * 0.42;
      const lat = ((i % 3) - 1) * 0.42 + (i % 2 === 0 ? 0.14 : -0.14);
      const span = 0.24 + (i % 3) * 0.08;
      const archHeight = radius * (1.16 + (i % 4) * 0.075);

      const dirA = new THREE.Vector3(
        Math.cos(lat) * Math.cos(lon - span),
        Math.sin(lat - 0.08),
        Math.cos(lat) * Math.sin(lon - span),
      ).normalize();

      const dirB = new THREE.Vector3(
        Math.cos(lat) * Math.cos(lon + span),
        Math.sin(lat + 0.08),
        Math.cos(lat) * Math.sin(lon + span),
      ).normalize();

      const mid = dirA.clone().add(dirB).normalize();
      const q1 = dirA.clone().lerp(mid, 0.5).normalize();
      const q3 = dirB.clone().lerp(mid, 0.5).normalize();

      const curve = new THREE.CatmullRomCurve3([
        dirA.clone().multiplyScalar(radius * 0.96),
        q1.multiplyScalar(radius * 1.07 + (archHeight - radius) * 0.72),
        mid.multiplyScalar(archHeight),
        q3.multiplyScalar(radius * 1.07 + (archHeight - radius) * 0.72),
        dirB.clone().multiplyScalar(radius * 0.96),
      ]);

      const tubeRadius = 0.055 + (i % 3) * 0.022;
      const geometry = new THREE.TubeGeometry(curve, 24, tubeRadius, 7, false);
      loops.push({ geometry, phase: i * 1.7 });
    }
    return loops;
  }, [radius, prominenceCount]);

  const prominenceMaterials = useMemo(() => {
    return prominences.map(
      (loop) =>
        new THREE.ShaderMaterial({
          vertexShader: prominenceVertexShader,
          fragmentShader: prominenceFragmentShader,
          uniforms: {
            uTime: { value: 0 },
            uPhase: { value: loop.phase },
            uMassFactor: { value: 1 },
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        }),
    );
  }, [prominences]);

  useEffect(() => {
    return () => {
      prominences.forEach((p) => p.geometry.dispose());
      prominenceMaterials.forEach((m) => m.dispose());
    };
  }, [prominences, prominenceMaterials]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    simTimeRef.current += isPaused ? dt * 0.2 : dt * Math.max(0.45, Math.min(timeScale, 2.5));

    const smoothMass = THREE.MathUtils.lerp(sunUniforms.uMassFactor.value, solarMassMultiplier, 0.08);
    sunUniforms.uTime.value = simTimeRef.current;
    sunUniforms.uMassFactor.value = smoothMass;

    coronaUniforms.uTime.value = simTimeRef.current;
    coronaUniforms.uMassFactor.value = smoothMass;

    for (let i = 0; i < prominenceMaterials.length; i++) {
      prominenceMaterials[i].uniforms.uTime.value = simTimeRef.current;
      prominenceMaterials[i].uniforms.uMassFactor.value = smoothMass;
    }

    if (groupRef.current) {
      const targetScale = 0.78 + 0.22 * Math.pow(solarMassMultiplier, 0.42);
      groupRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.08);
      groupRef.current.rotation.y += dt * (isPaused ? 0.015 : 0.065);
    }

    // 日冕体积辉光面片始终柔和正对摄像机
    if (coronaRef.current) {
      coronaRef.current.quaternion.copy(camera.quaternion);
    }
  });

  return (
    <group>
      {/* 太阳核心主光源：打造高对比度的真实宇宙昼夜晨昏线 */}
      <pointLight
        color={solarMassMultiplier > 1.85 ? '#dff4ff' : '#fff4db'}
        intensity={solarMassMultiplier > 1.85 ? 5.6 : 4.6}
        distance={280}
        decay={0.18}
      />

      {/* 体积日冕与流光射线（Billboard 无硬边渐变） */}
      <mesh ref={coronaRef} scale={0.78 + 0.22 * Math.pow(solarMassMultiplier, 0.42)}>
        <planeGeometry args={[radius * 5.6, radius * 5.6]} />
        <shaderMaterial
          vertexShader={coronaBillboardVertexShader}
          fragmentShader={coronaBillboardFragmentShader}
          uniforms={coronaUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>

      {/* 自转太阳本体与 3D 磁弧日珥 */}
      <group ref={groupRef}>
        <mesh
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
          }}
        >
          <sphereGeometry args={[radius, 64, 64]} />
          <shaderMaterial
            vertexShader={sunVertexShader}
            fragmentShader={sunFragmentShader}
            uniforms={sunUniforms}
            toneMapped={false}
          />
        </mesh>

        {/* 3D 磁弧日珥（Solar Prominences） */}
        {prominences.map((loop, idx) => (
          <mesh key={idx} geometry={loop.geometry} material={prominenceMaterials[idx]} />
        ))}
      </group>
    </group>
  );
};
