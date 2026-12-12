import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { DeepSpaceBodyId, GalaxyState } from '../../types/cosmos';
import { DEEP_SPACE_BODIES } from '../../data/deepSpaceData';
import { getDeviceQualityProfile } from '../../utils/device';

interface GalaxyGroupSceneProps {
  galaxyState: GalaxyState;
  selectedBodyId: string | null;
  onSelectBody: (id: DeepSpaceBodyId) => void;
  onCollisionProgressSync: (progress: number) => void;
  bodyPositionsRef: React.MutableRefObject<Record<string, THREE.Vector3>>;
}

/** 柔和星光粒子自定义着色器（支持每颗恒星独立尺寸与色彩，呈真实星云发光感） */
const starParticleVertexShader = /* glsl */ `
  attribute float aSize;
  varying vec3 vColor;
  void main() {
    vColor = color;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * (210.0 / max(-mvPos.z, 1.0)), 1.2, 26.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const starParticleFragmentShader = /* glsl */ `
  varying vec3 vColor;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d * d * 4.5);
    float halo = exp(-d * 2.1) * 0.45;
    float alpha = (core + halo) * smoothstep(1.0, 0.72, d);
    gl_FragColor = vec4(vColor * (1.05 + core * 0.65), alpha);
  }
`;

interface SpiralParticleSeed {
  localPos: THREE.Vector3;
  baseRadius: number;
  baseAngle: number;
  armIdx: number;
  yBase: number;
  orbitSpeed: number;
  tidalBias: number;
  // 流浪黑洞扰动状态
  displacedOffset: THREE.Vector3;
  displacedVel: THREE.Vector3;
}

function buildSpiralGalaxyData(
  count: number,
  radius: number,
  arms: number,
  spinTightness: number,
  tiltEuler: THREE.Euler,
  palette: { core: string; inner: string; outer: string; nebula: string },
  barred = false,
) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const seeds: SpiralParticleSeed[] = [];

  const cCore = new THREE.Color(palette.core);
  const cInner = new THREE.Color(palette.inner);
  const cOuter = new THREE.Color(palette.outer);
  const cNebula = new THREE.Color(palette.nebula);
  const tmpColor = new THREE.Color();
  const rotMat = new THREE.Matrix4().makeRotationFromEuler(tiltEuler);

  for (let i = 0; i < count; i++) {
    const isCore = i < count * 0.22;
    const armIdx = i % arms;
    const frac = isCore ? Math.pow(Math.random(), 2.2) * 0.26 : Math.pow(Math.random(), 0.78);
    const r = frac * radius;
    const branchAngle = (armIdx / arms) * Math.PI * 2;
    const swirl = r * spinTightness;

    const scatter = (0.35 + frac * 1.45) * (Math.random() - 0.5) * 1.45;
    const angle = branchAngle + swirl + scatter * 0.22;

    let lx = Math.cos(angle) * r + (Math.random() - 0.5) * (0.4 + frac * 1.6);
    let lz = Math.sin(angle) * r + (Math.random() - 0.5) * (0.4 + frac * 1.6);

    // 银河系棒状核球特征
    if (barred && isCore) {
      lx *= 1.45;
      lz *= 0.62;
    }

    const thickness = isCore ? 1.55 * (1 - frac * 2.2) : 0.45 + (1 - frac) * 0.55;
    const ly = (Math.random() - 0.5) * 2 * Math.max(0.2, thickness);

    const localVec = new THREE.Vector3(lx, ly, lz).applyMatrix4(rotMat);
    positions[i * 3] = localVec.x;
    positions[i * 3 + 1] = localVec.y;
    positions[i * 3 + 2] = localVec.z;

    if (frac < 0.22) {
      tmpColor.copy(cCore).lerp(cInner, frac / 0.22);
    } else if (Math.random() < 0.14) {
      tmpColor.copy(cNebula);
    } else {
      tmpColor.copy(cInner).lerp(cOuter, (frac - 0.22) / 0.78);
    }

    const lum = isCore ? 1.25 : 0.72 + Math.random() * 0.55;
    colors[i * 3] = tmpColor.r * lum;
    colors[i * 3 + 1] = tmpColor.g * lum;
    colors[i * 3 + 2] = tmpColor.b * lum;

    sizes[i] = isCore ? 1.4 + Math.random() * 1.4 : 0.75 + Math.pow(Math.random(), 2.4) * 2.2;

    seeds.push({
      localPos: localVec.clone(),
      baseRadius: r,
      baseAngle: Math.atan2(localVec.z, localVec.x),
      armIdx,
      yBase: localVec.y,
      orbitSpeed: 0.24 / (0.65 + frac * 1.8),
      tidalBias: (Math.random() - 0.5) * 2,
      displacedOffset: new THREE.Vector3(),
      displacedVel: new THREE.Vector3(),
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  return { geometry: geo, seeds };
}

function buildIrregularCloudData(
  count: number,
  radius: number,
  stretch: [number, number, number],
  palette: [string, string, string],
) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const cols = palette.map((c) => new THREE.Color(c));

  for (let i = 0; i < count; i++) {
    const r = Math.pow(Math.random(), 0.7) * radius;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const clump = Math.sin(theta * 3) * 0.35;

    positions[i * 3] = (r * Math.sin(phi) * Math.cos(theta) + clump) * stretch[0];
    positions[i * 3 + 1] = r * Math.cos(phi) * stretch[1];
    positions[i * 3 + 2] = (r * Math.sin(phi) * Math.sin(theta) - clump) * stretch[2];

    const c = cols[Math.random() < 0.25 ? 2 : Math.random() < 0.55 ? 0 : 1];
    const b = 0.7 + Math.random() * 0.65;
    colors[i * 3] = c.r * b;
    colors[i * 3 + 1] = c.g * b;
    colors[i * 3 + 2] = c.b * b;
    sizes[i] = 0.9 + Math.pow(Math.random(), 2) * 2.1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  return geo;
}

/** 遥远深空 M87* 喷流黑洞（65 亿倍太阳质量 + 5000 光年相对论双极蓝白喷流） */
const M87JetBlackHole: React.FC<{
  position: [number, number, number];
  onSelect: () => void;
}> = ({ position, onSelect }) => {
  const jetUniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    jetUniforms.uTime.value += dt;
    if (ringRef.current) {
      ringRef.current.rotation.z += dt * 0.8;
    }
  });

  const jetMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: jetUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            float along = vUv.y;
            float pulse = 0.65 + 0.35 * sin(along * 26.0 - uTime * 8.5);
            float core = pow(1.0 - abs(vUv.x - 0.5) * 2.0, 2.0);
            float fade = smoothstep(0.0, 0.08, along) * smoothstep(1.0, 0.15, along);
            vec3 col = mix(vec3(0.45, 0.78, 1.0), vec3(0.92, 0.97, 1.0), pulse * core);
            gl_FragColor = vec4(col * 2.2, fade * (0.45 + pulse * 0.55) * 0.85);
          }
        `,
      }),
    [jetUniforms],
  );

  useEffect(() => {
    return () => {
      jetMaterial.dispose();
    };
  }, [jetMaterial]);

  return (
    <group position={position} rotation={[0.42, 0.3, -0.52]}>
      {/* M87 椭圆星系金橙弥散星晕 */}
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <sphereGeometry args={[7.5, 24, 24]} />
        <meshBasicMaterial
          color="#fbbf24"
          transparent
          opacity={0.1}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* 事件视界漆黑核心 */}
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <sphereGeometry args={[1.4, 32, 32]} />
        <meshBasicMaterial color="#000000" />
      </mesh>

      {/* 标志性 EHT 橙金色甜甜圈吸积环 */}
      <mesh ref={ringRef} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.65, 3.8, 64]} />
        <meshBasicMaterial
          color={[2.4, 1.25, 0.35]}
          transparent
          opacity={0.88}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 上下 5000 光年相对论等离子体双极喷流 */}
      <mesh position={[0, 14, 0]} material={jetMaterial}>
        <cylinderGeometry args={[1.45, 0.18, 28, 20, 1, true]} />
      </mesh>
      <mesh position={[0, -14, 0]} rotation={[Math.PI, 0, 0]} material={jetMaterial}>
        <cylinderGeometry args={[1.45, 0.18, 28, 20, 1, true]} />
      </mesh>
    </group>
  );
};

export const GalaxyGroupScene: React.FC<GalaxyGroupSceneProps> = ({
  galaxyState,
  selectedBodyId,
  onSelectBody,
  onCollisionProgressSync,
  bodyPositionsRef,
}) => {
  const { isTouchDevice } = getDeviceQualityProfile();
  const mwCount = isTouchDevice ? 4200 : 8800;
  const andCount = isTouchDevice ? 5400 : 11500;
  const lmcCount = isTouchDevice ? 850 : 1700;
  const smcCount = isTouchDevice ? 550 : 1100;

  const starMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: starParticleVertexShader,
        fragmentShader: starParticleFragmentShader,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );

  // 构建银河系、仙女座、大小麦哲伦星云粒子数据
  const milkyWay = useMemo(
    () =>
      buildSpiralGalaxyData(
        mwCount,
        15.5,
        4,
        0.34,
        new THREE.Euler(0.32, 0.0, 0.14),
        { core: '#ffe8a3', inner: '#93c5fd', outer: '#3b82f6', nebula: '#f472b6' },
        true,
      ),
    [mwCount],
  );

  const andromeda = useMemo(
    () =>
      buildSpiralGalaxyData(
        andCount,
        21.5,
        2,
        0.26,
        new THREE.Euler(-0.58, 0.25, -0.35),
        { core: '#fde68a', inner: '#e9d5ff', outer: '#818cf8', nebula: '#c084fc' },
        false,
      ),
    [andCount],
  );

  const lmcGeo = useMemo(
    () => buildIrregularCloudData(lmcCount, 4.4, [1.35, 0.55, 0.95], ['#93c5fd', '#e0f2fe', '#f472b6']),
    [lmcCount],
  );
  const smcGeo = useMemo(
    () => buildIrregularCloudData(smcCount, 3.1, [1.55, 0.55, 0.65], ['#7dd3fc', '#cbd5e1', '#a78bfa']),
    [smcCount],
  );

  useEffect(() => {
    return () => {
      starMat.dispose();
      milkyWay.geometry.dispose();
      andromeda.geometry.dispose();
      lmcGeo.dispose();
      smcGeo.dispose();
    };
  }, [starMat, milkyWay, andromeda, lmcGeo, smcGeo]);

  const mwCenterRef = useRef(new THREE.Vector3(-24, 0, 6));
  const andCenterRef = useRef(new THREE.Vector3(28, 4, -8));
  const mwCoreRef = useRef<THREE.Group>(null);
  const andCoreRef = useRef<THREE.Group>(null);
  const rogueHoleRef = useRef<THREE.Group>(null);
  const roguePosRef = useRef(new THREE.Vector3(-48, 8, -28));
  const rogueTimeRef = useRef(0);
  const simProgressRef = useRef(0);
  const syncTimerRef = useRef(0);
  const spinAngleRef = useRef(0);

  // 初始化或重置粒子扰动与位置
  useEffect(() => {
    simProgressRef.current = 0;
    rogueTimeRef.current = 0;
    mwCenterRef.current.set(-24, 0, 6);
    andCenterRef.current.set(28, 4, -8);

    for (const s of milkyWay.seeds) {
      s.displacedOffset.set(0, 0, 0);
      s.displacedVel.set(0, 0, 0);
    }
    for (const s of andromeda.seeds) {
      s.displacedOffset.set(0, 0, 0);
      s.displacedVel.set(0, 0, 0);
    }

    DEEP_SPACE_BODIES.filter((b) => b.subView === 'group').forEach((b) => {
      bodyPositionsRef.current[b.id] = new THREE.Vector3(...b.position);
    });
  }, [galaxyState.resetCounter, milkyWay, andromeda, bodyPositionsRef]);

  // 当用户手动拖动碰撞进度条时同步内部进度
  useEffect(() => {
    if (Math.abs(galaxyState.collisionProgress - simProgressRef.current) > 0.04) {
      simProgressRef.current = galaxyState.collisionProgress;
    }
  }, [galaxyState.collisionProgress]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    spinAngleRef.current += dt * 0.16;

    // 1. 45 亿年银河系与仙女座大碰撞演化轨迹
    if (galaxyState.collisionActive && !galaxyState.collisionPaused) {
      simProgressRef.current = Math.min(1, simProgressRef.current + dt * 0.052);
      syncTimerRef.current += dt;
      if (syncTimerRef.current > 0.12) {
        syncTimerRef.current = 0;
        onCollisionProgressSync(simProgressRef.current);
      }
    }

    const p = simProgressRef.current;

    // 计算两座星系核心在碰撞各阶段的优雅螺旋轨迹
    // p=0: 分离相望 -> p=0.38: 初次擦身穿透 -> p=0.68: 甩出壮观潮汐尾后折返 -> p=1.0: 合并成“银仙星系”
    const sep =
      p < 0.42
        ? THREE.MathUtils.lerp(26, 4.2, Math.pow(p / 0.42, 1.35))
        : p < 0.68
          ? THREE.MathUtils.lerp(4.2, 11.5, Math.sin(((p - 0.42) / 0.26) * Math.PI))
          : THREE.MathUtils.lerp(4.2, 0.4, (p - 0.68) / 0.32);

    const orbitPhi = p * Math.PI * 2.85;
    const mwCx = -Math.cos(orbitPhi) * sep * 0.95;
    const mwCy = Math.sin(orbitPhi * 0.8) * sep * 0.12;
    const mwCz = Math.sin(orbitPhi) * sep * 0.55 + (1 - p) * 4;

    const andCx = Math.cos(orbitPhi) * sep * 1.05;
    const andCy = -Math.sin(orbitPhi * 0.8) * sep * 0.15 + (1 - p) * 3;
    const andCz = -Math.sin(orbitPhi) * sep * 0.55 - (1 - p) * 5;

    mwCenterRef.current.set(mwCx, mwCy, mwCz);
    andCenterRef.current.set(andCx, andCy, andCz);

    if (mwCoreRef.current) mwCoreRef.current.position.copy(mwCenterRef.current);
    if (andCoreRef.current) andCoreRef.current.position.copy(andCenterRef.current);

    bodyPositionsRef.current.milky_way = mwCenterRef.current.clone();
    bodyPositionsRef.current.andromeda = andCenterRef.current.clone();

    // 2. 流浪黑洞巡航轨迹（穿过银河系与仙女座旋臂，实时撕扯星流！）
    let rogueActive = galaxyState.rogueBlackHoleActive;
    if (rogueActive) {
      rogueTimeRef.current += dt * 0.34;
      const t = rogueTimeRef.current;
      roguePosRef.current.set(
        Math.sin(t * 0.85) * 34,
        Math.sin(t * 1.4) * 5.5,
        Math.cos(t * 0.65) * 22,
      );
      if (rogueHoleRef.current) {
        rogueHoleRef.current.position.copy(roguePosRef.current);
        rogueHoleRef.current.rotation.y += dt * 2.2;
      }
    }

    // 3. 实时更新星系粒子坐标（含自转 + 大碰撞潮汐尾拉伸 + 流浪黑洞引力扭曲）
    const updateGalaxyParticles = (
      geo: THREE.BufferGeometry,
      seeds: SpiralParticleSeed[],
      center: THREE.Vector3,
      otherCenter: THREE.Vector3,
      spinDir: number,
    ) => {
      const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const tidalStrength = p > 0.26 ? Math.sin(Math.min(1, (p - 0.26) / 0.52) * Math.PI) : 0;
      const mergeRelax = p > 0.72 ? (p - 0.72) / 0.28 : 0;

      const diffX = otherCenter.x - center.x;
      const diffY = otherCenter.y - center.y;
      const diffZ = otherCenter.z - center.z;
      const diffLen = Math.sqrt(diffX * diffX + diffY * diffY + diffZ * diffZ) + 0.001;
      const dirX = diffX / diffLen;
      const dirY = diffY / diffLen;
      const dirZ = diffZ / diffLen;

      const rx = roguePosRef.current.x;
      const ry = roguePosRef.current.y;
      const rz = roguePosRef.current.z;

      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i];
        const a = spinAngleRef.current * s.orbitSpeed * spinDir;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);

        // 绕星系自身旋转
        let x = s.localPos.x * cosA - s.localPos.z * sinA;
        let y = s.localPos.y;
        let z = s.localPos.x * sinA + s.localPos.z * cosA;

        // 大碰撞潮汐尾物理变形（外围恒星被拉出长达十万光年的弧形星流！）
        if (tidalStrength > 0.01) {
          const outerFactor = Math.min(1.8, s.baseRadius / 11);
          const pull = tidalStrength * outerFactor * 10.5 * s.tidalBias;
          x += dirX * pull - dirZ * pull * 0.55;
          y += dirY * pull + Math.sin(s.baseAngle + p * 6) * tidalStrength * 3.8 * outerFactor;
          z += dirZ * pull + dirX * pull * 0.55;
        }

        // 终幕融合松弛：逐渐膨胀交织成柔和的巨型椭圆“银仙星系”
        if (mergeRelax > 0.01) {
          const puff = 1 - mergeRelax * 0.16;
          x *= puff;
          z *= puff;
          y = y * (1 + mergeRelax * 2.4) + Math.sin(s.baseAngle * 2.3 + s.tidalBias * 4) * mergeRelax * 5.2;
        }

        let wx = center.x + x;
        let wy = center.y + y;
        let wz = center.z + z;

        // 流浪黑洞近距离引力漩涡拉扯
        if (rogueActive) {
          const dx = rx - (wx + s.displacedOffset.x);
          const dy = ry - (wy + s.displacedOffset.y);
          const dz = rz - (wz + s.displacedOffset.z);
          const dSq = dx * dx + dy * dy + dz * dz;

          if (dSq < 190 && dSq > 1.2) {
            const invD = 1 / Math.sqrt(dSq);
            const pullForce = (54 / (dSq + 4.0)) * dt;
            // 向心拉扯 + 漩涡切向甩尾
            s.displacedVel.x += (dx * invD * pullForce - dz * invD * pullForce * 0.9);
            s.displacedVel.y += dy * invD * pullForce;
            s.displacedVel.z += (dz * invD * pullForce + dx * invD * pullForce * 0.9);
          }
          s.displacedOffset.addScaledVector(s.displacedVel, dt * 8.5);
          s.displacedVel.multiplyScalar(0.95);
          s.displacedOffset.multiplyScalar(0.985);
          wx += s.displacedOffset.x;
          wy += s.displacedOffset.y;
          wz += s.displacedOffset.z;
        } else if (s.displacedOffset.lengthSq() > 0.001) {
          s.displacedOffset.multiplyScalar(0.92);
          wx += s.displacedOffset.x;
          wy += s.displacedOffset.y;
          wz += s.displacedOffset.z;
        }

        arr[i * 3] = wx;
        arr[i * 3 + 1] = wy;
        arr[i * 3 + 2] = wz;
      }
      posAttr.needsUpdate = true;
    };

    updateGalaxyParticles(milkyWay.geometry, milkyWay.seeds, mwCenterRef.current, andCenterRef.current, 1);
    updateGalaxyParticles(andromeda.geometry, andromeda.seeds, andCenterRef.current, mwCenterRef.current, -0.85);
  });

  const groupBodies = useMemo(
    () => DEEP_SPACE_BODIES.filter((b) => b.subView === 'group'),
    [],
  );

  return (
    <group>
      {/* 银河系发光粒子星海 */}
      <points geometry={milkyWay.geometry} material={starMat} frustumCulled={false} />
      {/* 银河系核心高亮核球与可点击命中区 */}
      <group ref={mwCoreRef} position={[-24, 0, 6]}>
        <mesh
          onClick={(e) => {
            e.stopPropagation();
            onSelectBody('milky_way');
          }}
        >
          <sphereGeometry args={[2.2, 24, 24]} />
          <meshBasicMaterial
            color={[2.2, 1.8, 1.1]}
            transparent
            opacity={0.72}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <mesh
          onClick={(e) => {
            e.stopPropagation();
            onSelectBody('milky_way');
          }}
        >
          <sphereGeometry args={[9.5, 16, 16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        {galaxyState.showLabels && (
          <Html position={[0, 5.2, 0]} center distanceFactor={62} zIndexRange={[10, 0]}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectBody('milky_way');
              }}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap border transition-transform cursor-pointer ${
                selectedBodyId === 'milky_way'
                  ? 'bg-sky-500/95 border-sky-200 text-white scale-110 shadow-lg shadow-sky-400/50'
                  : 'bg-slate-950/90 border-sky-400/55 text-sky-200 hover:border-sky-300'
              }`}
            >
              🌀 银河系
            </button>
          </Html>
        )}
      </group>

      {/* 仙女座星系发光粒子星海 */}
      <points geometry={andromeda.geometry} material={starMat} frustumCulled={false} />
      <group ref={andCoreRef} position={[28, 4, -8]}>
        <mesh
          onClick={(e) => {
            e.stopPropagation();
            onSelectBody('andromeda');
          }}
        >
          <sphereGeometry args={[2.8, 24, 24]} />
          <meshBasicMaterial
            color={[2.3, 1.75, 1.45]}
            transparent
            opacity={0.78}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <mesh
          onClick={(e) => {
            e.stopPropagation();
            onSelectBody('andromeda');
          }}
        >
          <sphereGeometry args={[12.5, 16, 16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        {galaxyState.showLabels && (
          <Html position={[0, 6.5, 0]} center distanceFactor={64} zIndexRange={[10, 0]}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectBody('andromeda');
              }}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap border transition-transform cursor-pointer ${
                selectedBodyId === 'andromeda'
                  ? 'bg-purple-500/95 border-purple-200 text-white scale-110 shadow-lg shadow-purple-400/50'
                  : 'bg-slate-950/90 border-purple-400/55 text-purple-200 hover:border-purple-300'
              }`}
            >
              🌌 仙女座星系 (M31)
            </button>
          </Html>
        )}
      </group>

      {/* 大麦哲伦星云 */}
      <group position={[-18, -12, 22]}>
        <points geometry={lmcGeo} material={starMat} />
        <mesh
          onClick={(e) => {
            e.stopPropagation();
            onSelectBody('lmc');
          }}
        >
          <sphereGeometry args={[5.0, 14, 14]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        {galaxyState.showLabels && (
          <Html position={[0, 3.6, 0]} center distanceFactor={58} zIndexRange={[10, 0]}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectBody('lmc');
              }}
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap border cursor-pointer ${
                selectedBodyId === 'lmc'
                  ? 'bg-pink-500/95 border-pink-200 text-white scale-110'
                  : 'bg-slate-950/90 border-pink-400/50 text-pink-200'
              }`}
            >
              大麦哲伦星云
            </button>
          </Html>
        )}
      </group>

      {/* 小麦哲伦星云 */}
      <group position={[-8, -16, 26]}>
        <points geometry={smcGeo} material={starMat} />
        <mesh
          onClick={(e) => {
            e.stopPropagation();
            onSelectBody('smc');
          }}
        >
          <sphereGeometry args={[4.2, 14, 14]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        {galaxyState.showLabels && (
          <Html position={[0, 2.8, 0]} center distanceFactor={58} zIndexRange={[10, 0]}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectBody('smc');
              }}
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap border cursor-pointer ${
                selectedBodyId === 'smc'
                  ? 'bg-sky-500/95 border-sky-200 text-white scale-110'
                  : 'bg-slate-950/90 border-sky-400/50 text-sky-200'
              }`}
            >
              小麦哲伦星云
            </button>
          </Html>
        )}
      </group>

      {/* 远处 M87* 相对论喷流黑洞 */}
      <M87JetBlackHole position={[4, 24, -62]} onSelect={() => onSelectBody('m87')} />
      {galaxyState.showLabels && (
        <Html position={[4, 33, -62]} center distanceFactor={80} zIndexRange={[10, 0]}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectBody('m87');
            }}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
              selectedBodyId === 'm87'
                ? 'bg-amber-500/95 border-amber-200 text-white scale-110'
                : 'bg-slate-950/90 border-amber-400/55 text-amber-200'
            }`}
          >
            🕳️ M87* 喷流黑洞
          </button>
        </Html>
      )}

      {/* 远处经典草帽星系 (M104)：耀眼金色核球 + 漆黑对称尘埃帽檐 */}
      <group
        position={[-34, 18, -42]}
        rotation={[0.14, 0.35, -0.18]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectBody('sombrero');
        }}
      >
        <mesh scale={[1.35, 0.72, 1.35]}>
          <sphereGeometry args={[3.4, 24, 24]} />
          <meshBasicMaterial
            color="#fde68a"
            transparent
            opacity={0.78}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[3.4, 9.2, 64]} />
          <meshBasicMaterial
            color="#fef3c7"
            transparent
            opacity={0.62}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
        {/* 标志性暗黑星际尘埃带 */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
          <ringGeometry args={[6.4, 8.9, 64]} />
          <meshBasicMaterial color="#1e1b2e" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {galaxyState.showLabels && (
        <Html position={[-34, 24.5, -42]} center distanceFactor={78} zIndexRange={[10, 0]}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectBody('sombrero');
            }}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
              selectedBodyId === 'sombrero'
                ? 'bg-amber-500/95 border-amber-200 text-white scale-110'
                : 'bg-slate-950/90 border-amber-400/55 text-amber-200'
            }`}
          >
            👒 草帽星系 M104
          </button>
        </Html>
      )}

      {/* 流浪黑洞入侵体（带扭曲引力光晕） */}
      {galaxyState.rogueBlackHoleActive && (
        <group ref={rogueHoleRef} position={[-34, 4, 0]}>
          <mesh>
            <sphereGeometry args={[2.1, 32, 32]} />
            <meshBasicMaterial color="#000000" />
          </mesh>
          <mesh rotation={[Math.PI / 2.4, 0, 0]}>
            <ringGeometry args={[2.3, 4.4, 48]} />
            <meshBasicMaterial
              color={[1.9, 0.85, 2.8]}
              transparent
              opacity={0.85}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh>
            <sphereGeometry args={[3.2, 24, 24]} />
            <meshBasicMaterial
              color="#a855f7"
              transparent
              opacity={0.22}
              side={THREE.BackSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          <Html position={[0, 4.2, 0]} center distanceFactor={58} zIndexRange={[10, 0]}>
            <div className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-950/90 border border-purple-400 text-purple-200 whitespace-nowrap animate-pulse">
              ⚠️ 流浪黑洞入侵中
            </div>
          </Html>
        </group>
      )}

      {/* 确保大麦哲伦、小麦哲伦、M87* 的坐标始终注册在 bodyPositionsRef */}
      {groupBodies.length > 0 && null}
    </group>
  );
};
