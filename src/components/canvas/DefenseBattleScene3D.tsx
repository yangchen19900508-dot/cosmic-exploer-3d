import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DefensePlanet } from '../../types/cosmos';
import {
  getEarthCloudsTexture,
  getPlanetTexture,
  tryLoadExternalTexture,
} from '../../utils/proceduralTextures';
import { getDeviceQualityProfile } from '../../utils/device';
import { EarthCloudsMesh, EarthSurfaceMesh, RockyPlanetHDMesh } from './PlanetShaders';

export interface DefenseBattleSignal {
  planet: DefensePlanet;
  isPlaying: boolean;
  /** 0 (远空) -> 1 (撞击行星护盾) */
  meteorProgress: number;
  shieldRatio: number; // 0 ~ 1
  /** 最近一次武器开火或护盾受击事件 */
  effectType: 'none' | 'laser-hit' | 'shield-hit';
  effectSeq: number;
}

interface DefenseBattleScene3DProps {
  battleSignalRef: React.MutableRefObject<DefenseBattleSignal>;
}

const PLANET_POS = new THREE.Vector3(-4.6, -0.5, 0);
const PLANET_RADIUS = 3.2;
const SHIELD_RADIUS = 3.72;
const METEOR_START = new THREE.Vector3(14.5, 4.6, -1.8);
const METEOR_IMPACT = new THREE.Vector3(-1.3, 0.7, 0.55);

const TURRET_OFFSETS = [
  new THREE.Vector3(2.9, 2.35, 1.8),
  new THREE.Vector3(3.45, -0.25, 2.1),
  new THREE.Vector3(2.1, -2.55, 1.9),
];

/** 构建带不规则棱角凹凸的真实 3D 陨石几何体 */
function createJaggedMeteorGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.95, 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n =
      Math.sin(v.x * 3.7 + 0.5) * Math.cos(v.y * 4.1 - 0.3) * Math.sin(v.z * 3.3 + 1.1);
    const scale = 0.82 + n * 0.28 + (i % 7) * 0.018;
    v.multiplyScalar(scale);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** 轨道激光防卫卫星炮台 3D 模型 */
const OrbitalDefenseTurret: React.FC<{
  turretRef: (el: THREE.Group | null) => void;
}> = ({ turretRef }) => {
  return (
    <group ref={turretRef}>
      {/* 主炮台核心舱 */}
      <mesh>
        <octahedronGeometry args={[0.32, 0]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.22} />
      </mesh>
      {/* 发光蓝青能量炮口 */}
      <mesh position={[0, 0, 0.36]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.1, 0.14, 0.42, 12]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#38bdf8"
          emissiveIntensity={1.6}
          metalness={0.6}
          roughness={0.2}
        />
      </mesh>
      {/* 两侧金色太阳能翼 */}
      <mesh position={[-0.58, 0, 0]}>
        <boxGeometry args={[0.68, 0.04, 0.28]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.85} roughness={0.2} />
      </mesh>
      <mesh position={[0.58, 0, 0]}>
        <boxGeometry args={[0.68, 0.04, 0.28]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.85} roughness={0.2} />
      </mesh>
    </group>
  );
};

export const DefenseBattleScene3D: React.FC<DefenseBattleScene3DProps> = ({ battleSignalRef }) => {
  const { sphereSegments } = getDeviceQualityProfile();
  const [planetKind, setPlanetKind] = useState<DefensePlanet>(battleSignalRef.current.planet);

  // 地球 & 火星高清贴图
  const [earthDay, setEarthDay] = useState<THREE.Texture>(() => getPlanetTexture('earth'));
  const [earthClouds, setEarthClouds] = useState<THREE.Texture>(() => getEarthCloudsTexture());
  const [earthNight, setEarthNight] = useState<THREE.Texture | null>(null);
  const [earthSpec, setEarthSpec] = useState<THREE.Texture | null>(null);
  const [earthNorm, setEarthNorm] = useState<THREE.Texture | null>(null);
  const [marsDay, setMarsDay] = useState<THREE.Texture>(() => getPlanetTexture('mars'));
  const [marsBump, setMarsBump] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    tryLoadExternalTexture('earth.jpg', setEarthDay, false);
    tryLoadExternalTexture('earth_clouds.png', setEarthClouds, false);
    tryLoadExternalTexture('earth_lights.jpg', setEarthNight, false);
    tryLoadExternalTexture('earth_specular.jpg', setEarthSpec, true);
    tryLoadExternalTexture('earth_normal.jpg', setEarthNorm, true);
    tryLoadExternalTexture('mars.jpg', setMarsDay, false);
    tryLoadExternalTexture('mars_bump.jpg', setMarsBump, true);
  }, []);

  const planetSpinRef = useRef<THREE.Mesh>(null);
  const cloudsSpinRef = useRef<THREE.Mesh>(null);
  const shieldMeshRef = useRef<THREE.Mesh>(null);
  const turretRefs = useRef<(THREE.Group | null)[]>([]);
  const laserRefs = useRef<(THREE.Mesh | null)[]>([]);
  const meteorGroupRef = useRef<THREE.Group>(null);
  const meteorRockRef = useRef<THREE.Mesh>(null);
  const tailPointsRef = useRef<THREE.Points>(null);

  // 爆炸粒子与冲击波
  const blastPointsRef = useRef<THREE.Points>(null);
  const shockRingRef = useRef<THREE.Mesh>(null);
  const blastCoreRef = useRef<THREE.Mesh>(null);

  const lastEffectSeqRef = useRef(0);
  const effectTimerRef = useRef(99);
  const activeEffectTypeRef = useRef<'none' | 'laser-hit' | 'shield-hit'>('none');
  const blastOriginRef = useRef(new THREE.Vector3());
  const meteorPosRef = useRef(METEOR_START.clone());

  // 陨石几何体与火焰尾焰粒子
  const meteorGeo = useMemo(() => createJaggedMeteorGeometry(), []);
  const warningLineObj = useMemo(() => {
    const geo = new THREE.BufferGeometry().setFromPoints([METEOR_START, METEOR_IMPACT]);
    const mat = new THREE.LineBasicMaterial({
      color: '#f43f5e',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    return new THREE.Line(geo, mat);
  }, []);

  const tailCount = 160;
  const { tailGeo, tailSeeds } = useMemo(() => {
    const pos = new Float32Array(tailCount * 3);
    const col = new Float32Array(tailCount * 3);
    const seeds: { t: number; ox: number; oy: number; oz: number }[] = [];
    const cHot = new THREE.Color('#fef08a');
    const cFire = new THREE.Color('#f97316');
    const cSmoke = new THREE.Color('#dc2626');
    const tmp = new THREE.Color();

    for (let i = 0; i < tailCount; i++) {
      const t = i / tailCount;
      seeds.push({
        t,
        ox: (Math.random() - 0.5) * (0.3 + t * 1.1),
        oy: (Math.random() - 0.5) * (0.3 + t * 1.1),
        oz: (Math.random() - 0.5) * (0.3 + t * 1.1),
      });
      if (t < 0.35) tmp.copy(cHot).lerp(cFire, t / 0.35);
      else tmp.copy(cFire).lerp(cSmoke, (t - 0.35) / 0.65);
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return { tailGeo: geo, tailSeeds: seeds };
  }, []);

  // 180 块爆炸四散碎石粒子
  const blastCount = 180;
  const { blastGeo, blastVels } = useMemo(() => {
    const pos = new Float32Array(blastCount * 3);
    const col = new Float32Array(blastCount * 3);
    const vels: THREE.Vector3[] = [];
    const c1 = new THREE.Color('#fef08a');
    const c2 = new THREE.Color('#38bdf8');
    const c3 = new THREE.Color('#fb923c');
    const tmp = new THREE.Color();

    for (let i = 0; i < blastCount; i++) {
      const dir = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5,
      ).normalize();
      const speed = 3.2 + Math.random() * 9.5;
      vels.push(dir.multiplyScalar(speed));
      tmp.copy(i % 3 === 0 ? c1 : i % 3 === 1 ? c2 : c3).multiplyScalar(1.4);
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return { blastGeo: geo, blastVels: vels };
  }, []);

  useEffect(() => {
    return () => {
      meteorGeo.dispose();
      warningLineObj.geometry.dispose();
      (warningLineObj.material as THREE.Material).dispose();
      tailGeo.dispose();
      blastGeo.dispose();
    };
  }, [meteorGeo, warningLineObj, tailGeo, blastGeo]);

  const tmpDir = useMemo(() => new THREE.Vector3(), []);
  const tmpMid = useMemo(() => new THREE.Vector3(), []);
  const upAxis = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const tmpQuat = useMemo(() => new THREE.Quaternion(), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const sig = battleSignalRef.current;

    if (sig.planet !== planetKind) {
      setPlanetKind(sig.planet);
    }

    // 1. 主角星球缓慢自转
    if (planetSpinRef.current) planetSpinRef.current.rotation.y += dt * 0.16;
    if (cloudsSpinRef.current) cloudsSpinRef.current.rotation.y += dt * 0.21;

    // 2. 检测新开火或撞击事件
    if (sig.effectSeq !== lastEffectSeqRef.current) {
      lastEffectSeqRef.current = sig.effectSeq;
      activeEffectTypeRef.current = sig.effectType;
      effectTimerRef.current = 0;
      blastOriginRef.current.copy(
        sig.effectType === 'shield-hit' ? METEOR_IMPACT : meteorPosRef.current,
      );
    }

    // 3. 更新来袭 3D 陨石坐标与火焰尾焰
    const showMeteor =
      sig.isPlaying &&
      !(activeEffectTypeRef.current !== 'none' && effectTimerRef.current < 1.15);

    if (sig.isPlaying && activeEffectTypeRef.current === 'none') {
      const p = THREE.MathUtils.clamp(sig.meteorProgress, 0, 1);
      meteorPosRef.current.lerpVectors(METEOR_START, METEOR_IMPACT, p);
      // 略微弧线俯冲，更有立体空间速度感
      meteorPosRef.current.y += Math.sin(p * Math.PI) * 1.15;
    } else if (!sig.isPlaying) {
      meteorPosRef.current.copy(METEOR_START);
    }

    if (meteorGroupRef.current) {
      meteorGroupRef.current.visible = showMeteor;
      if (showMeteor) {
        meteorGroupRef.current.position.copy(meteorPosRef.current);
        const approachScale = 0.72 + sig.meteorProgress * 0.52;
        meteorGroupRef.current.scale.setScalar(approachScale);
      }
    }
    if (meteorRockRef.current && showMeteor) {
      meteorRockRef.current.rotation.x += dt * 2.6;
      meteorRockRef.current.rotation.y += dt * 3.1;
    }

    // 火焰尾焰方向始终背向飞行方向
    if (tailPointsRef.current && showMeteor) {
      const posAttr = tailGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const backDir = tmpDir.subVectors(METEOR_START, METEOR_IMPACT).normalize();
      const tNow = state.clock.elapsedTime;
      for (let i = 0; i < tailCount; i++) {
        const s = tailSeeds[i];
        const flicker = ((s.t + tNow * 1.8) % 1);
        const len = flicker * 4.4;
        arr[i * 3] = backDir.x * len + s.ox * flicker;
        arr[i * 3 + 1] = backDir.y * len + s.oy * flicker;
        arr[i * 3 + 2] = backDir.z * len + s.oz * flicker;
      }
      posAttr.needsUpdate = true;
    }

    // 4. 3 座轨道防卫卫星炮台缓慢悬浮并始终瞄准陨石
    const tClock = state.clock.elapsedTime;
    const aimTarget = showMeteor ? meteorPosRef.current : blastOriginRef.current;
    TURRET_OFFSETS.forEach((baseOff, idx) => {
      const grp = turretRefs.current[idx];
      if (!grp) return;
      grp.position.set(
        PLANET_POS.x + baseOff.x + Math.sin(tClock * 1.2 + idx * 2) * 0.16,
        PLANET_POS.y + baseOff.y + Math.cos(tClock * 1.1 + idx * 1.7) * 0.16,
        PLANET_POS.z + baseOff.z,
      );
      grp.lookAt(aimTarget);
    });

    // 5. 推进激光拦截与爆炸 / 护盾受击动画
    const isEffectAlive = effectTimerRef.current < 1.35 && activeEffectTypeRef.current !== 'none';
    if (isEffectAlive) {
      effectTimerRef.current += dt;
      const et = effectTimerRef.current;

      // 5a. 3 道高能轨道激光束（命中瞬间前 0.42 秒耀眼齐射！）
      const showLasers = activeEffectTypeRef.current === 'laser-hit' && et < 0.42;
      laserRefs.current.forEach((beam, idx) => {
        if (!beam) return;
        const turret = turretRefs.current[idx];
        beam.visible = showLasers && Boolean(turret);
        if (showLasers && turret) {
          const start = turret.position;
          const end = blastOriginRef.current;
          const dist = start.distanceTo(end);
          tmpMid.addVectors(start, end).multiplyScalar(0.5);
          beam.position.copy(tmpMid);
          tmpDir.subVectors(end, start).normalize();
          tmpQuat.setFromUnitVectors(upAxis, tmpDir);
          beam.quaternion.copy(tmpQuat);
          const thickness = (1 - et / 0.42) * 1.45 + 0.35;
          beam.scale.set(thickness, dist, thickness);
        }
      });

      // 5b. 180 块炽热爆炸碎石粒子四散飞溅
      if (blastPointsRef.current) {
        blastPointsRef.current.visible = true;
        blastPointsRef.current.position.copy(blastOriginRef.current);
        const posAttr = blastGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const drag = 1 - Math.exp(-et * 2.2);
        for (let i = 0; i < blastCount; i++) {
          const v = blastVels[i];
          arr[i * 3] = v.x * drag * 0.9;
          arr[i * 3 + 1] = v.y * drag * 0.9;
          arr[i * 3 + 2] = v.z * drag * 0.9;
        }
        posAttr.needsUpdate = true;
        (blastPointsRef.current.material as THREE.PointsMaterial).opacity = Math.max(
          0,
          1 - et / 1.25,
        );
      }

      // 5c. 扩张冲击波圆环 + 耀眼核爆光球
      if (shockRingRef.current) {
        shockRingRef.current.visible = et < 0.95;
        shockRingRef.current.position.copy(blastOriginRef.current);
        shockRingRef.current.lookAt(state.camera.position);
        const rs = 0.4 + Math.pow(et / 0.95, 0.55) * 5.6;
        shockRingRef.current.scale.setScalar(rs);
        const mat = shockRingRef.current.material as THREE.MeshBasicMaterial;
        mat.color.set(activeEffectTypeRef.current === 'shield-hit' ? '#fb7185' : '#38bdf8');
        mat.opacity = Math.max(0, (1 - et / 0.95) * 0.92);
      }
      if (blastCoreRef.current) {
        blastCoreRef.current.visible = et < 0.45;
        blastCoreRef.current.position.copy(blastOriginRef.current);
        const cs = 0.6 + (1 - et / 0.45) * 2.4;
        blastCoreRef.current.scale.setScalar(cs);
        const mat = blastCoreRef.current.material as THREE.MeshBasicMaterial;
        mat.color.set(activeEffectTypeRef.current === 'shield-hit' ? '#f97316' : '#fef08a');
        mat.opacity = Math.max(0, 1 - et / 0.45);
      }
    } else {
      activeEffectTypeRef.current = 'none';
      laserRefs.current.forEach((b) => {
        if (b) b.visible = false;
      });
      if (blastPointsRef.current) blastPointsRef.current.visible = false;
      if (shockRingRef.current) shockRingRef.current.visible = false;
      if (blastCoreRef.current) blastCoreRef.current.visible = false;
    }

    // 6. 行星科幻能量护盾（受击时变红剧烈闪动，平时泛着冷静保护蓝光）
    if (shieldMeshRef.current) {
      shieldMeshRef.current.rotation.y -= dt * 0.12;
      const mat = shieldMeshRef.current.material as THREE.MeshBasicMaterial;
      const hitFlash =
        activeEffectTypeRef.current === 'shield-hit' && effectTimerRef.current < 0.85;
      if (hitFlash) {
        mat.color.set('#f43f5e');
        mat.opacity = 0.36 + Math.sin(effectTimerRef.current * 28) * 0.18;
      } else {
        mat.color.set(sig.planet === 'earth' ? '#38bdf8' : '#fb923c');
        mat.opacity = 0.11 + sig.shieldRatio * 0.08;
      }
    }
  });

  return (
    <group>
      {/* 强烈电影太阳侧逆光，打亮地球/火星与来袭燃烧陨石立体质感 */}
      <directionalLight position={[18, 10, 14]} intensity={2.2} color="#fff7ed" />
      <pointLight position={[8, 4, 6]} intensity={1.8} color="#38bdf8" />

      {/* 1. 左下方宏大 3D 主角守护星球（高清地球或高清火星） */}
      <group position={PLANET_POS}>
        {planetKind === 'earth' ? (
          <>
            <EarthSurfaceMesh
              radius={PLANET_RADIUS}
              segments={sphereSegments}
              dayMap={earthDay}
              nightMap={earthNight}
              specularMap={earthSpec}
              normalMap={earthNorm}
              onClick={() => {}}
              spinRef={planetSpinRef}
            />
            <EarthCloudsMesh
              radius={PLANET_RADIUS * 1.016}
              segments={sphereSegments}
              cloudMap={earthClouds}
              cloudsRef={cloudsSpinRef}
            />
          </>
        ) : (
          <RockyPlanetHDMesh
            radius={PLANET_RADIUS}
            segments={sphereSegments}
            map={marsDay}
            bumpMap={marsBump}
            isMars
            reliefStrength={1.4}
            dispScale={0.07}
            onClick={() => {}}
            spinRef={planetSpinRef}
          />
        )}

        {/* 六边形科幻行星能量护盾网球 */}
        <mesh ref={shieldMeshRef}>
          <icosahedronGeometry args={[SHIELD_RADIUS, 3]} />
          <meshBasicMaterial
            color="#38bdf8"
            wireframe
            transparent
            opacity={0.18}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* 2. 3 座真实 3D 轨道离子激光防卫炮台 */}
      {TURRET_OFFSETS.map((_, idx) => (
        <OrbitalDefenseTurret
          key={idx}
          turretRef={(el) => {
            turretRefs.current[idx] = el;
          }}
        />
      ))}

      {/* 3. 3 道 3D 轨道高能拦截激光束 */}
      {TURRET_OFFSETS.map((_, idx) => (
        <mesh
          key={`beam_${idx}`}
          ref={(el) => {
            laserRefs.current[idx] = el;
          }}
          visible={false}
        >
          <cylinderGeometry args={[0.09, 0.09, 1, 10]} />
          <meshBasicMaterial
            color={idx === 1 ? '#ffffff' : '#38bdf8'}
            transparent
            opacity={0.95}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* 4. 红色陨石来袭预警轨迹线 */}
      <primitive object={warningLineObj} />

      {/* 5. 真正 3D 旋转燃烧来袭小行星 + 火焰粒子尾焰 */}
      <group ref={meteorGroupRef} visible={false}>
        <mesh ref={meteorRockRef} geometry={meteorGeo}>
          <meshStandardMaterial
            color="#57392b"
            emissive="#ea580c"
            emissiveIntensity={1.25}
            roughness={0.85}
            metalness={0.15}
          />
        </mesh>
        {/* 陨石前端大气灼烧光晕 */}
        <mesh>
          <sphereGeometry args={[1.28, 18, 18]} />
          <meshBasicMaterial
            color="#fb923c"
            transparent
            opacity={0.34}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <points ref={tailPointsRef} geometry={tailGeo}>
          <pointsMaterial
            size={0.36}
            vertexColors
            transparent
            opacity={0.9}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </points>
      </group>

      {/* 6. 激光击碎 / 撞击护盾 3D 爆炸碎石与冲击波特效 */}
      <points ref={blastPointsRef} geometry={blastGeo} visible={false}>
        <pointsMaterial
          size={0.38}
          vertexColors
          transparent
          opacity={0.95}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </points>
      <mesh ref={shockRingRef} visible={false}>
        <ringGeometry args={[0.76, 1.0, 40]} />
        <meshBasicMaterial
          color="#38bdf8"
          transparent
          opacity={0.9}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={blastCoreRef} visible={false}>
        <sphereGeometry args={[1, 18, 18]} />
        <meshBasicMaterial
          color="#fef08a"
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
