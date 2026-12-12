import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { DeepSpaceBodyId, GalaxyState } from '../../types/cosmos';
import { DEEP_SPACE_BODIES } from '../../data/deepSpaceData';
import { getDeviceQualityProfile } from '../../utils/device';

interface GalaxyInteriorSceneProps {
  galaxyState: GalaxyState;
  selectedBodyId: string | null;
  onSelectBody: (id: DeepSpaceBodyId) => void;
  bodyPositionsRef: React.MutableRefObject<Record<string, THREE.Vector3>>;
}

/**
 * 1. 电影《星际穿越》卡冈图雅级超大质量黑洞（人马座 A*）：
 * - 漆黑事件视界球体
 * - 面向相机的引力透镜光环 Shader（弯曲到上下两极的吸积盘光弧 + 锐利光子环）
 * - 3D 倾斜高速旋转多普勒增亮吸积盘 Shader（一侧逼近炽白，一侧远离深橙红）
 */
const lensingHaloVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const lensingHaloFragmentShader = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;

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

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);

    // 1. 极锐利光子环（Photon Ring，紧贴事件视界边缘 r ≈ 0.34）
    float photonRing = exp(-pow((r - 0.345) * 28.0, 2.0));

    // 2. 引力透镜把黑洞背面吸积盘掰弯到上方与下方形成的拱形光弧
    float polarWeight = pow(abs(sin(angle)), 1.35);
    float swirl = noise(vec2(angle * 4.5 + uTime * 0.75, r * 14.0 - uTime * 0.4));
    float lensedArc = exp(-pow((r - 0.41) * 9.5, 2.0)) * (0.45 + 0.55 * polarWeight) * (0.72 + 0.55 * swirl);

    // 3. 外层柔和引力扭曲散射晕
    float softGlow = exp(-max(0.0, r - 0.34) * 5.2) * 0.45 * smoothstep(1.0, 0.55, r);

    // 多普勒左右不对称增亮（左侧靠近观测者炽白金，右侧远离偏暗橙红）
    float doppler = 1.0 - p.x * 0.42;

    vec3 hotWhite = vec3(1.0, 0.94, 0.78);
    vec3 warmGold = vec3(1.0, 0.56, 0.14);
    vec3 deepAmber = vec3(0.88, 0.24, 0.04);

    vec3 col = mix(deepAmber, warmGold, clamp(swirl + 0.25, 0.0, 1.0));
    col = mix(col, hotWhite, clamp(photonRing * 0.9 + max(0.0, -p.x) * 0.35, 0.0, 1.0));

    // 视界内部保持绝对漆黑
    float shadowCut = smoothstep(0.305, 0.335, r);
    float alpha = (photonRing * 1.15 + lensedArc * 0.92 + softGlow) * shadowCut;

    gl_FragColor = vec4(col * doppler * 1.75, clamp(alpha, 0.0, 1.0));
  }
`;

const accretionDiskVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalPos;
  void main() {
    vUv = uv;
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const accretionDiskFragmentShader = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vLocalPos;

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

  void main() {
    float r = length(vLocalPos.xy);
    // 内径 2.7 -> 外径 9.2 归一化
    float normR = clamp((r - 2.7) / (9.2 - 2.7), 0.0, 1.0);
    float angle = atan(vLocalPos.y, vLocalPos.x);

    // 内圈转得极快、外圈稍慢（开普勒剪切螺旋丝带）
    float spiral1 = noise(vec2(angle * 3.0 + normR * 12.0 - uTime * (2.6 - normR * 1.4), normR * 18.0));
    float spiral2 = noise(vec2(angle * 7.0 - normR * 16.0 - uTime * 1.9, normR * 28.0));
    float bands = 0.5 + 0.5 * sin(normR * 36.0 + spiral1 * 5.0 - uTime * 2.2);
    float plasma = clamp(spiral1 * 0.55 + spiral2 * 0.3 + bands * 0.35, 0.0, 1.0);

    // 相对论多普勒效应（左侧朝我们逼近显著增亮）
    float doppler = 0.72 + 0.55 * clamp(-vLocalPos.x / 6.5, -0.5, 0.9);

    vec3 innerCol = vec3(1.0, 0.96, 0.85);
    vec3 midCol = vec3(1.0, 0.54, 0.12);
    vec3 outerCol = vec3(0.68, 0.14, 0.03);

    vec3 col = mix(innerCol, midCol, smoothstep(0.0, 0.45, normR));
    col = mix(col, outerCol, smoothstep(0.42, 0.98, normR));

    float edgeFade = smoothstep(0.0, 0.09, normR) * smoothstep(1.0, 0.25, normR);
    float alpha = edgeFade * (0.35 + plasma * 0.75);

    gl_FragColor = vec4(col * doppler * (1.25 + (1.0 - normR) * 0.9), clamp(alpha, 0.0, 0.95));
  }
`;

const SupermassiveBlackHole: React.FC<{ onSelect: () => void }> = ({ onSelect }) => {
  const { camera } = useThree();
  const { isTouchDevice } = getDeviceQualityProfile();
  const haloRef = useRef<THREE.Mesh>(null);
  const dustRef = useRef<THREE.Points>(null);

  const haloUniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const diskUniforms = useMemo(() => ({ uTime: { value: 0 } }), []);

  // 绕吸积盘高速旋转的炽热尘埃粒子流
  const dustGeo = useMemo(() => {
    const count = isTouchDevice ? 800 : 1600;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c1 = new THREE.Color('#fde68a');
    const c2 = new THREE.Color('#fb923c');
    const c3 = new THREE.Color('#38bdf8');

    for (let i = 0; i < count; i++) {
      const r = 3.1 + Math.pow(Math.random(), 0.75) * 9.5;
      const a = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * (0.25 + (r - 3) * 0.06);
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(a) * r;

      const c = r < 5.2 ? c1 : Math.random() < 0.14 ? c3 : c2;
      colors[i * 3] = c.r * 1.3;
      colors[i * 3 + 1] = c.g * 1.3;
      colors[i * 3 + 2] = c.b * 1.3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, [isTouchDevice]);

  useEffect(() => {
    return () => {
      dustGeo.dispose();
    };
  }, [dustGeo]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    haloUniforms.uTime.value += dt;
    diskUniforms.uTime.value += dt;
    if (haloRef.current) {
      haloRef.current.quaternion.copy(camera.quaternion);
    }
    if (dustRef.current) {
      dustRef.current.rotation.y += dt * 0.45;
    }
  });

  return (
    <group>
      {/* 绝对漆黑的事件视界 */}
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <sphereGeometry args={[2.4, 48, 48]} />
        <meshBasicMaterial color="#000000" />
      </mesh>

      {/* 面向相机的引力透镜上下弯曲光环 + 锐利光子环 */}
      <mesh ref={haloRef}>
        <planeGeometry args={[14.8, 14.8]} />
        <shaderMaterial
          vertexShader={lensingHaloVertexShader}
          fragmentShader={lensingHaloFragmentShader}
          uniforms={haloUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>

      {/* 3D 倾斜高速旋转吸积盘 */}
      <group rotation={[0.24, 0, -0.18]}>
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
          }}
        >
          <ringGeometry args={[2.7, 9.2, 96, 6]} />
          <shaderMaterial
            vertexShader={accretionDiskVertexShader}
            fragmentShader={accretionDiskFragmentShader}
            uniforms={diskUniforms}
            transparent
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </mesh>

        {/* 旋转吸积星尘粒子 */}
        <points ref={dustRef} geometry={dustGeo}>
          <pointsMaterial
            size={0.14}
            vertexColors
            transparent
            opacity={0.75}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </points>
      </group>
    </group>
  );
};

/**
 * 2. 创生之柱星云（Pillars of Creation）：三根高耸的体积星际尘埃巨柱 + 内部新生幼恒星
 *    支持【🔭 韦布望远镜红外线透视】：开启后尘埃柱晶莹半透明，内部隐藏的数十颗闪烁原恒星瞬间亮起！
 */
const PillarsOfCreation: React.FC<{
  position: [number, number, number];
  infraredMode: boolean;
  onSelect: () => void;
}> = ({ position, infraredMode, onSelect }) => {
  const { isTouchDevice } = getDeviceQualityProfile();
  const groupRef = useRef<THREE.Group>(null);

  const { cloudGeo, babyStarsGeo } = useMemo(() => {
    const count = isTouchDevice ? 1200 : 2400;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const pillars = [
      { x: -3.2, h: 12.5, r: 2.1, lean: 0.18 },
      { x: 0.4, h: 9.8, r: 1.75, lean: 0.12 },
      { x: 3.4, h: 7.2, r: 1.45, lean: 0.22 },
    ];

    const cTeal = new THREE.Color('#14b8a6');
    const cGold = new THREE.Color('#f59e0b');
    const cRose = new THREE.Color('#ec4899');
    const cStar = new THREE.Color('#fef08a');
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const p = pillars[i % pillars.length];
      const t = Math.pow(Math.random(), 0.78);
      const y = (t - 0.45) * p.h;
      const rad = p.r * (1.2 - t * 0.48) * Math.sqrt(Math.random());
      const a = Math.random() * Math.PI * 2;
      const wobble = Math.sin(t * 5.2 + p.x) * 0.42;

      positions[i * 3] = p.x + t * p.h * p.lean + Math.cos(a) * rad + wobble;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(a) * rad * 0.9 + (Math.random() - 0.5) * 0.9;

      if (Math.random() < 0.08 && t > 0.55) {
        tmp.copy(cStar).multiplyScalar(2.1);
      } else if (t > 0.72) {
        tmp.copy(cTeal).lerp(cGold, Math.random() * 0.55);
      } else {
        tmp.copy(cGold).lerp(cRose, Math.random() * 0.55).multiplyScalar(0.85);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    // 韦布红外线透视下显现的 90 颗柱内刚诞生原恒星（Protostars）
    const starCount = 90;
    const sPos = new Float32Array(starCount * 3);
    const sCol = new Float32Array(starCount * 3);
    const cIr1 = new THREE.Color('#ff5533');
    const cIr2 = new THREE.Color('#fef08a');
    for (let i = 0; i < starCount; i++) {
      const p = pillars[i % pillars.length];
      const t = 0.25 + Math.random() * 0.72;
      const y = (t - 0.45) * p.h;
      const rad = p.r * 0.42 * Math.random();
      const a = Math.random() * Math.PI * 2;
      const wobble = Math.sin(t * 5.2 + p.x) * 0.42;
      sPos[i * 3] = p.x + t * p.h * p.lean + Math.cos(a) * rad + wobble;
      sPos[i * 3 + 1] = y;
      sPos[i * 3 + 2] = Math.sin(a) * rad;
      tmp.copy(i % 2 === 0 ? cIr1 : cIr2).multiplyScalar(2.4);
      sCol[i * 3] = tmp.r;
      sCol[i * 3 + 1] = tmp.g;
      sCol[i * 3 + 2] = tmp.b;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));

    return { cloudGeo: geo, babyStarsGeo: sGeo };
  }, [isTouchDevice]);

  useEffect(() => {
    return () => {
      cloudGeo.dispose();
      babyStarsGeo.dispose();
    };
  }, [cloudGeo, babyStarsGeo]);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += Math.min(delta, 0.05) * 0.04;
    }
  });

  return (
    <group ref={groupRef} position={position}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <sphereGeometry args={[7.8, 16, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <mesh position={[-1.4, 4.2, 0]}>
        <sphereGeometry args={[1.6, 16, 16]} />
        <meshBasicMaterial
          color={infraredMode ? '#fb7185' : '#2dd4bf'}
          transparent
          opacity={infraredMode ? 0.32 : 0.22}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[1.4, 2.2, 0.4]}>
        <sphereGeometry args={[1.4, 16, 16]} />
        <meshBasicMaterial
          color={infraredMode ? '#f97316' : '#fbbf24'}
          transparent
          opacity={infraredMode ? 0.3 : 0.18}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* 尘埃柱粒子（红外透视模式下变晶莹半透明，让内部幼恒星一览无遗！） */}
      <points geometry={cloudGeo}>
        <pointsMaterial
          size={infraredMode ? 0.56 : 0.8}
          vertexColors
          transparent
          opacity={infraredMode ? 0.2 : 0.64}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </points>

      {/* 韦布红外线透视专属：内部隐藏闪烁的 90 颗新生小红星 */}
      {infraredMode && (
        <points geometry={babyStarsGeo}>
          <pointsMaterial
            size={0.85}
            vertexColors
            transparent
            opacity={0.98}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </points>
      )}
    </group>
  );
};

/**
 * 4. 蟹状星云（超新星爆发遗迹）：支持一键引爆超新星炽白冲击波重播！
 */
const CrabSupernovaNebula: React.FC<{
  position: [number, number, number];
  supernovaTrigger: number;
  onSelect: () => void;
}> = ({ position, supernovaTrigger, onSelect }) => {
  const { isTouchDevice } = getDeviceQualityProfile();
  const groupRef = useRef<THREE.Group>(null);
  const shockRef = useRef<THREE.Mesh>(null);
  const flashRef = useRef<THREE.Mesh>(null);
  const blastTimeRef = useRef(99);
  const prevTriggerRef = useRef(supernovaTrigger);

  const nebulaGeo = useMemo(() => {
    const count = isTouchDevice ? 950 : 1850;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const cCore = new THREE.Color('#38bdf8');
    const cMid = new THREE.Color('#f43f5e');
    const cEdge = new THREE.Color('#fb923c');
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const filament = 0.72 + 0.35 * Math.sin(theta * 5) * Math.cos(phi * 4);
      const r = (1.2 + Math.pow(Math.random(), 0.55) * 4.4) * filament;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta) * 1.25;
      positions[i * 3 + 1] = r * Math.cos(phi) * 0.92;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      if (r < 2.3) {
        tmp.copy(cCore).multiplyScalar(1.6);
      } else if (r < 4.2) {
        tmp.copy(cMid).lerp(cCore, 0.25);
      } else {
        tmp.copy(cEdge).lerp(cMid, 0.4);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, [isTouchDevice]);

  useEffect(() => () => nebulaGeo.dispose(), [nebulaGeo]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (supernovaTrigger !== prevTriggerRef.current) {
      prevTriggerRef.current = supernovaTrigger;
      blastTimeRef.current = 0;
    }

    if (groupRef.current) {
      groupRef.current.rotation.y += dt * 0.14;
      groupRef.current.rotation.z += dt * 0.05;
    }

    if (blastTimeRef.current < 4.2) {
      blastTimeRef.current += dt;
      const t = blastTimeRef.current / 4.2;
      if (shockRef.current) {
        shockRef.current.visible = true;
        const s = 0.5 + Math.pow(t, 0.65) * 14.5;
        shockRef.current.scale.setScalar(s);
        (shockRef.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t) * 0.85);
      }
      if (flashRef.current) {
        flashRef.current.visible = t < 0.45;
        const fs = 0.6 + (1 - Math.abs(t - 0.15) * 3) * 4.5;
        flashRef.current.scale.setScalar(Math.max(0.2, fs));
        (flashRef.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t * 2.4);
      }
    } else {
      if (shockRef.current) shockRef.current.visible = false;
      if (flashRef.current) flashRef.current.visible = false;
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
        <sphereGeometry args={[6.4, 16, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <group ref={groupRef}>
        {/* 中心高速旋转小中子星核 */}
        <mesh>
          <sphereGeometry args={[0.45, 16, 16]} />
          <meshBasicMaterial color="#e0f2fe" toneMapped={false} />
        </mesh>
        <points geometry={nebulaGeo}>
          <pointsMaterial
            size={0.58}
            vertexColors
            transparent
            opacity={0.78}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </points>
      </group>

      {/* 超新星爆发冲击波球壳与炽白核爆闪光 */}
      <mesh ref={shockRef} visible={false}>
        <sphereGeometry args={[1, 24, 24]} />
        <meshBasicMaterial
          color="#38bdf8"
          transparent
          opacity={0.75}
          wireframe
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={flashRef} visible={false}>
        <sphereGeometry args={[1, 20, 20]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.95}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
};

/**
 * 5. 双星吸血鬼吸积桥（Vampire Binary）：蓝巨星气体被致密伴星拉扯成螺旋吸积光桥
 */
const VampireBinarySystem: React.FC<{
  position: [number, number, number];
  onSelect: () => void;
}> = ({ position, onSelect }) => {
  const orbitRef = useRef<THREE.Group>(null);
  const streamGeo = useMemo(() => {
    const count = 320;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c1 = new THREE.Color('#60a5fa');
    const c2 = new THREE.Color('#fef08a');
    const tmp = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const t = i / count; // 0 蓝巨星 -> 1 致密吸积盘
      const x = THREE.MathUtils.lerp(-3.2, 3.0, t);
      const curveZ = Math.sin(t * Math.PI) * 1.35 + (Math.random() - 0.5) * 0.35;
      const curveY = (Math.random() - 0.5) * (0.45 - t * 0.25);
      positions[i * 3] = x;
      positions[i * 3 + 1] = curveY;
      positions[i * 3 + 2] = curveZ;
      tmp.copy(c1).lerp(c2, t);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, []);

  useEffect(() => () => streamGeo.dispose(), [streamGeo]);

  useFrame((_, delta) => {
    if (orbitRef.current) {
      orbitRef.current.rotation.y += Math.min(delta, 0.05) * 0.72;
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
        <sphereGeometry args={[6.8, 16, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <group ref={orbitRef}>
        {/* 蓝色大伴星 */}
        <mesh position={[-3.4, 0, 0]}>
          <sphereGeometry args={[2.1, 24, 24]} />
          <meshBasicMaterial color="#60a5fa" toneMapped={false} />
        </mesh>
        <mesh position={[-3.4, 0, 0]}>
          <sphereGeometry args={[2.55, 20, 20]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.25} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>

        {/* 发光虹吸气体光桥 */}
        <points geometry={streamGeo}>
          <pointsMaterial size={0.34} vertexColors transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </points>

        {/* 致密白矮星/黑洞 + 炽亮吸积盘 */}
        <group position={[3.2, 0, 0]}>
          <mesh>
            <sphereGeometry args={[0.45, 18, 18]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2 + 0.25, 0, 0]}>
            <ringGeometry args={[0.7, 2.35, 48]} />
            <meshBasicMaterial
              color="#fbbf24"
              transparent
              opacity={0.78}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
};

/**
 * 3. 毫秒脉冲星（宇宙超级灯塔）：高速自转致密中子星 + 倾斜双极电磁光柱 + 磁力线环
 */
const PulsarLighthouse: React.FC<{
  position: [number, number, number];
  onSelect: () => void;
}> = ({ position, onSelect }) => {
  const spinRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (spinRef.current) {
      // 脉冲星标志性的高速灯塔扫射旋转
      spinRef.current.rotation.y += Math.min(delta, 0.05) * 4.8;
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
        <sphereGeometry args={[5.5, 16, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <group ref={spinRef}>
        {/* 磁轴倾斜 36° 形成周期扫射灯塔效应 */}
        <group rotation={[0.62, 0, 0.25]}>
          {/* 致密炽蓝中子星本体 */}
          <mesh>
            <sphereGeometry args={[0.85, 28, 28]} />
            <meshBasicMaterial color={[2.2, 2.8, 3.6]} toneMapped={false} />
          </mesh>

          {/* 磁层发光光晕 */}
          <mesh>
            <sphereGeometry args={[1.65, 24, 24]} />
            <meshBasicMaterial
              color="#38bdf8"
              transparent
              opacity={0.28}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>

          {/* 南北磁极双极强辐射锥形灯塔光束 */}
          <mesh position={[0, 8.5, 0]}>
            <cylinderGeometry args={[2.1, 0.16, 17, 20, 1, true]} />
            <meshBasicMaterial
              color={[0.6, 2.0, 3.2]}
              transparent
              opacity={0.42}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, -8.5, 0]} rotation={[Math.PI, 0, 0]}>
            <cylinderGeometry args={[2.1, 0.16, 17, 20, 1, true]} />
            <meshBasicMaterial
              color={[0.6, 2.0, 3.2]}
              transparent
              opacity={0.42}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>

          {/* 偶极磁力线环 */}
          {[0, Math.PI / 3, (Math.PI * 2) / 3].map((rot, idx) => (
            <mesh key={idx} rotation={[0, rot, 0]}>
              <torusGeometry args={[2.6, 0.04, 10, 48]} />
              <meshBasicMaterial
                color="#7dd3fc"
                transparent
                opacity={0.35}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
};

/** 360° 环绕银河旋臂内部星海背景 */
const GalacticArmAmbientStars: React.FC = () => {
  const { isTouchDevice } = getDeviceQualityProfile();
  const pointsRef = useRef<THREE.Points>(null);

  const geo = useMemo(() => {
    const count = isTouchDevice ? 1600 : 3200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color('#fde68a'),
      new THREE.Color('#93c5fd'),
      new THREE.Color('#e0f2fe'),
      new THREE.Color('#c084fc'),
      new THREE.Color('#f472b6'),
    ];

    for (let i = 0; i < count; i++) {
      const r = 28 + Math.random() * 88;
      const a = Math.random() * Math.PI * 2;
      const band = (Math.random() - 0.5) * (Math.random() < 0.65 ? 16 : 64);
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = band;
      positions[i * 3 + 2] = Math.sin(a) * r;

      const c = palette[Math.floor(Math.random() * palette.length)];
      const lum = 0.55 + Math.random() * 0.75;
      colors[i * 3] = c.r * lum;
      colors[i * 3 + 1] = c.g * lum;
      colors[i * 3 + 2] = c.b * lum;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  }, [isTouchDevice]);

  useEffect(() => () => geo.dispose(), [geo]);

  useFrame((_, delta) => {
    if (pointsRef.current) {
      pointsRef.current.rotation.y += Math.min(delta, 0.05) * 0.012;
    }
  });

  return (
    <points ref={pointsRef} geometry={geo}>
      <pointsMaterial
        size={0.55}
        vertexColors
        transparent
        opacity={0.85}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
};

export const GalaxyInteriorScene: React.FC<GalaxyInteriorSceneProps> = ({
  galaxyState,
  selectedBodyId,
  onSelectBody,
  bodyPositionsRef,
}) => {
  useEffect(() => {
    DEEP_SPACE_BODIES.filter((b) => b.subView === 'interior').forEach((b) => {
      bodyPositionsRef.current[b.id] = new THREE.Vector3(...b.position);
    });
  }, [bodyPositionsRef]);

  return (
    <group>
      {/* 环绕 360° 的银河旋臂璀璨星海 */}
      <GalacticArmAmbientStars />

      {/* 核心：人马座 A* 超大质量黑洞 */}
      <SupermassiveBlackHole onSelect={() => onSelectBody('sgr_a')} />
      {galaxyState.showLabels && (
        <Html position={[0, 6.8, 0]} center distanceFactor={36} zIndexRange={[10, 0]}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectBody('sgr_a');
            }}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
              selectedBodyId === 'sgr_a'
                ? 'bg-orange-500/95 border-amber-200 text-white scale-110 shadow-lg shadow-orange-400/50'
                : 'bg-slate-950/90 border-orange-400/60 text-amber-200'
            }`}
          >
            🕳️ 人马座 A* 黑洞
          </button>
        </Html>
      )}

      {/* 创生之柱星云（支持韦布望远镜红外线透视） */}
      <PillarsOfCreation
        position={[-26, 6, -18]}
        infraredMode={galaxyState.infraredMode}
        onSelect={() => onSelectBody('pillars')}
      />
      {galaxyState.showLabels && (
        <Html position={[-26, 14.5, -18]} center distanceFactor={44} zIndexRange={[10, 0]}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectBody('pillars');
            }}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
              selectedBodyId === 'pillars'
                ? 'bg-teal-500/95 border-teal-200 text-white scale-110'
                : 'bg-slate-950/90 border-teal-400/60 text-teal-200'
            }`}
          >
            {galaxyState.infraredMode ? '🔭 创生之柱（红外透视原恒星！）' : '✨ 创生之柱星云'}
          </button>
        </Html>
      )}

      {/* 脉冲星（宇宙灯塔） */}
      <PulsarLighthouse position={[26, -4, -15]} onSelect={() => onSelectBody('pulsar')} />
      {galaxyState.showLabels && (
        <Html position={[26, 4.2, -15]} center distanceFactor={44} zIndexRange={[10, 0]}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectBody('pulsar');
            }}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
              selectedBodyId === 'pulsar'
                ? 'bg-sky-500/95 border-sky-200 text-white scale-110'
                : 'bg-slate-950/90 border-sky-400/60 text-sky-200'
            }`}
          >
            ⚡ 脉冲星（宇宙灯塔）
          </button>
        </Html>
      )}

      {/* 蟹状星云（超新星爆发遗迹） */}
      <CrabSupernovaNebula
        position={[-22, -10, 18]}
        supernovaTrigger={galaxyState.supernovaTrigger}
        onSelect={() => onSelectBody('crab_nebula')}
      />
      {galaxyState.showLabels && (
        <Html position={[-22, -3.5, 18]} center distanceFactor={44} zIndexRange={[10, 0]}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectBody('crab_nebula');
            }}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
              selectedBodyId === 'crab_nebula'
                ? 'bg-rose-500/95 border-rose-200 text-white scale-110'
                : 'bg-slate-950/90 border-rose-400/60 text-rose-200'
            }`}
          >
            💥 蟹状星云（超新星遗迹）
          </button>
        </Html>
      )}

      {/* 双星吸血鬼吸积桥 */}
      <VampireBinarySystem position={[24, 10, 16]} onSelect={() => onSelectBody('vampire_binary')} />
      {galaxyState.showLabels && (
        <Html position={[24, 15.8, 16]} center distanceFactor={44} zIndexRange={[10, 0]}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectBody('vampire_binary');
            }}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
              selectedBodyId === 'vampire_binary'
                ? 'bg-blue-500/95 border-blue-200 text-white scale-110'
                : 'bg-slate-950/90 border-blue-400/60 text-blue-200'
            }`}
          >
            🧛 双星吸血鬼吸积桥
          </button>
        </Html>
      )}
    </group>
  );
};
