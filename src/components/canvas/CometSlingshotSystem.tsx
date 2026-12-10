import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { CelestialBodyId, SlingshotTriggerPayload } from '../../types/cosmos';
import { BASE_SOLAR_MU, IMPACT_FUN_MESSAGES, SOLAR_BODY_MAP, SOLAR_SYSTEM_BODIES } from '../../data/solarSystemData';
import { audioEngine } from '../../utils/audioEngine';

interface CometSlingshotSystemProps {
  slingshotMode: boolean;
  slingshotPower: number;
  solarMassMultiplier: number;
  timeScale: number;
  isPaused: boolean;
  resetCounter: number;
  bodyPositionsRef: React.MutableRefObject<Record<string, THREE.Vector3>>;
  swallowedSetRef: React.MutableRefObject<Set<CelestialBodyId>>;
  quickLaunchTrigger: SlingshotTriggerPayload | null;
  externalExplosionRef: React.MutableRefObject<((pos: THREE.Vector3, color: string, scale?: number) => void) | null>;
  onImpactEvent: (bodyId: CelestialBodyId, message: string) => void;
}

interface ActiveComet {
  id: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  trail: THREE.Vector3[];
  color: string;
}

interface ActiveExplosion {
  id: number;
  origin: THREE.Vector3;
  age: number;
  duration: number;
  color: THREE.Color;
  scale: number;
  velocities: THREE.Vector3[];
}

const MAX_TRAIL_POINTS = 34;
const EXPLOSION_PARTICLES = 44;

const CometVisual: React.FC<{ comet: ActiveComet }> = ({ comet }) => {
  const headRef = useRef<THREE.Mesh>(null);
  const lineGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(MAX_TRAIL_POINTS * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  const lineObj = useMemo(() => {
    const mat = new THREE.LineBasicMaterial({
      color: comet.color,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(lineGeo, mat);
    line.frustumCulled = false;
    return line;
  }, [lineGeo, comet.color]);

  useEffect(() => {
    return () => {
      lineGeo.dispose();
      (lineObj.material as THREE.Material).dispose();
    };
  }, [lineGeo, lineObj]);

  useFrame(() => {
    if (headRef.current) {
      headRef.current.position.copy(comet.pos);
    }
    const posAttr = lineGeo.getAttribute('position') as THREE.BufferAttribute;
    const count = comet.trail.length;
    for (let i = 0; i < MAX_TRAIL_POINTS; i++) {
      const p = comet.trail[Math.min(i, count - 1)] || comet.pos;
      posAttr.setXYZ(i, p.x, p.y, p.z);
    }
    posAttr.needsUpdate = true;
    lineGeo.setDrawRange(0, Math.min(count, MAX_TRAIL_POINTS));
  });

  return (
    <group>
      <mesh ref={headRef}>
        <sphereGeometry args={[0.34, 14, 14]} />
        <meshBasicMaterial color={[2.2, 2.6, 3.2]} toneMapped={false} />
      </mesh>
      <primitive object={lineObj} />
    </group>
  );
};

const ExplosionVisual: React.FC<{ explosion: ActiveExplosion }> = ({ explosion }) => {
  const pointsRef = useRef<THREE.Points>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const flashRef = useRef<THREE.Mesh>(null);

  const particlesGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(EXPLOSION_PARTICLES * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      particlesGeo.dispose();
    };
  }, [particlesGeo]);

  useFrame(() => {
    const progress = Math.min(1, explosion.age / explosion.duration);
    const easeOut = 1 - Math.pow(1 - progress, 3);
    const fade = Math.max(0, 1 - progress);

    const posAttr = particlesGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < EXPLOSION_PARTICLES; i++) {
      const v = explosion.velocities[i];
      const dist = easeOut * 3.8 * explosion.scale;
      posAttr.setXYZ(
        i,
        explosion.origin.x + v.x * dist,
        explosion.origin.y + v.y * dist,
        explosion.origin.z + v.z * dist,
      );
    }
    posAttr.needsUpdate = true;

    if (pointsRef.current) {
      const mat = pointsRef.current.material as THREE.PointsMaterial;
      mat.opacity = fade;
      mat.size = (0.48 - progress * 0.25) * explosion.scale;
    }

    if (ringRef.current) {
      ringRef.current.position.copy(explosion.origin);
      const s = (0.35 + easeOut * 4.5) * explosion.scale;
      ringRef.current.scale.set(s, s, s);
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = fade * 0.82;
    }

    if (flashRef.current) {
      flashRef.current.position.copy(explosion.origin);
      const fs = (0.6 + progress * 2.2) * explosion.scale;
      flashRef.current.scale.set(fs, fs, fs);
      const mat = flashRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (1 - progress * 2.4)) * 0.9;
    }
  });

  return (
    <group>
      <points ref={pointsRef} geometry={particlesGeo} frustumCulled={false}>
        <pointsMaterial
          color={explosion.color}
          size={0.45}
          transparent
          opacity={1}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </points>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.72, 1.0, 32]} />
        <meshBasicMaterial
          color={explosion.color}
          transparent
          opacity={0.8}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={flashRef}>
        <sphereGeometry args={[0.8, 16, 16]} />
        <meshBasicMaterial
          color={[3.0, 2.2, 1.2]}
          transparent
          opacity={0.9}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
};

export const CometSlingshotSystem: React.FC<CometSlingshotSystemProps> = ({
  slingshotMode,
  slingshotPower,
  solarMassMultiplier,
  timeScale,
  isPaused,
  resetCounter,
  bodyPositionsRef,
  swallowedSetRef,
  quickLaunchTrigger,
  externalExplosionRef,
  onImpactEvent,
}) => {
  const cometsRef = useRef<ActiveComet[]>([]);
  const explosionsRef = useRef<ActiveExplosion[]>([]);
  const nextIdRef = useRef(1);

  const [cometsState, setCometsState] = useState<ActiveComet[]>([]);
  const [explosionsState, setExplosionsState] = useState<ActiveExplosion[]>([]);

  // 弹弓拖拽瞄准状态
  const [aimState, setAimState] = useState<{
    start: THREE.Vector3;
    current: THREE.Vector3;
  } | null>(null);

  const spawnExplosion = (origin: THREE.Vector3, hexColor: string, scale = 1) => {
    const velocities: THREE.Vector3[] = [];
    for (let i = 0; i < EXPLOSION_PARTICLES; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 0.45 + Math.random() * 0.95;
      velocities.push(
        new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed * 0.65,
          Math.sin(phi) * Math.sin(theta) * speed,
        ),
      );
    }

    const exp: ActiveExplosion = {
      id: nextIdRef.current++,
      origin: origin.clone(),
      age: 0,
      duration: 1.25,
      color: new THREE.Color(hexColor).multiplyScalar(1.9),
      scale,
      velocities,
    };

    explosionsRef.current = [...explosionsRef.current.slice(-8), exp];
    setExplosionsState([...explosionsRef.current]);
  };

  // 向父组件暴露爆炸触发器（太阳吞噬行星时复用）
  useEffect(() => {
    externalExplosionRef.current = spawnExplosion;
    return () => {
      externalExplosionRef.current = null;
    };
  }, [externalExplosionRef]);

  // 重置太阳系时清空彗星与爆炸
  useEffect(() => {
    cometsRef.current = [];
    explosionsRef.current = [];
    setCometsState([]);
    setExplosionsState([]);
    setAimState(null);
  }, [resetCounter]);

  const launchComet = (origin: THREE.Vector3, velocity: THREE.Vector3) => {
    const colors = ['#38bdf8', '#fb923c', '#a78bfa', '#34d399'];
    const comet: ActiveComet = {
      id: nextIdRef.current++,
      pos: origin.clone(),
      vel: velocity.clone(),
      age: 0,
      trail: [origin.clone()],
      color: colors[nextIdRef.current % colors.length],
    };
    cometsRef.current = [...cometsRef.current.slice(-11), comet];
    setCometsState([...cometsRef.current]);
    audioEngine.playLaunchComet();
  };

  // 响应 HUD“一键发射彗星”按钮
  useEffect(() => {
    if (!quickLaunchTrigger) return;

    const candidates = SOLAR_SYSTEM_BODIES.filter(
      (b) => b.id !== 'moon' && !swallowedSetRef.current.has(b.id),
    );
    const targetId =
      quickLaunchTrigger.targetBodyId && !swallowedSetRef.current.has(quickLaunchTrigger.targetBodyId)
        ? quickLaunchTrigger.targetBodyId
        : candidates[Math.floor(Math.random() * candidates.length)]?.id || 'sun';

    const targetPos = bodyPositionsRef.current[targetId]?.clone() || new THREE.Vector3(0, 0, 0);
    // 在目标外侧偏斜处发射一颗带有弧线引力的彗星
    const angle = Math.atan2(targetPos.z, targetPos.x) + (Math.random() > 0.5 ? 0.55 : -0.55);
    const launchDist = Math.max(18, targetPos.length() + 14);
    const origin = new THREE.Vector3(Math.cos(angle) * launchDist, (Math.random() - 0.5) * 1.2, Math.sin(angle) * launchDist);

    const toTarget = targetPos.clone().sub(origin);
    const speed = (10.5 + slingshotPower * 2.2) * Math.sqrt(Math.max(0.4, solarMassMultiplier));
    const vel = toTarget.normalize().multiplyScalar(speed);
    launchComet(origin, vel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickLaunchTrigger]);

  // 预测弹弓瞄准时的重力弯曲轨迹线
  const previewLineObj = useMemo(() => {
    if (!aimState) return null;
    const pull = aimState.start.clone().sub(aimState.current);
    const pullLen = Math.min(pull.length(), 22);
    if (pullLen < 0.6) return null;

    const vel = pull.normalize().multiplyScalar(pullLen * (1.25 + slingshotPower * 0.25));
    const pos = aimState.start.clone();
    const mu = BASE_SOLAR_MU * solarMassMultiplier;
    const pts: THREE.Vector3[] = [pos.clone()];

    for (let i = 0; i < 48; i++) {
      const rSq = pos.lengthSq() + 1.5;
      const acc = pos.clone().multiplyScalar(-mu / Math.pow(rSq, 1.5));
      vel.addScaledVector(acc, 0.08);
      pos.addScaledVector(vel, 0.08);
      pts.push(pos.clone());
      if (pos.length() < 3.2) break;
    }

    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    return line;
  }, [aimState, slingshotPower, solarMassMultiplier]);

  const elasticLineObj = useMemo(() => {
    if (!aimState) return null;
    const geo = new THREE.BufferGeometry().setFromPoints([aimState.start, aimState.current]);
    const mat = new THREE.LineBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.95,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    return line;
  }, [aimState]);

  useEffect(() => {
    return () => {
      if (previewLineObj) {
        previewLineObj.geometry.dispose();
        (previewLineObj.material as THREE.Material).dispose();
      }
      if (elasticLineObj) {
        elasticLineObj.geometry.dispose();
        (elasticLineObj.material as THREE.Material).dispose();
      }
    };
  }, [previewLineObj, elasticLineObj]);

  // 实时物理推进彗星与爆炸特效
  useFrame((_, delta) => {
    const rawDt = Math.min(delta, 0.05);
    const simDt = isPaused ? rawDt * 0.25 : rawDt * Math.max(0.6, Math.min(timeScale, 2.5));
    const mu = BASE_SOLAR_MU * solarMassMultiplier;

    let cometsChanged = false;
    const survivingComets: ActiveComet[] = [];

    for (const c of cometsRef.current) {
      c.age += rawDt;
      if (c.age > 24 || c.pos.length() > 140) {
        cometsChanged = true;
        continue;
      }

      // 3 次子步积分保证高速撞击精准不穿模
      const subSteps = 3;
      const subDt = simDt / subSteps;
      let hitBody: CelestialBodyId | null = null;

      for (let s = 0; s < subSteps; s++) {
        // 太阳引力
        const rSq = c.pos.lengthSq() + 1.8;
        const accelFactor = -mu / Math.pow(rSq, 1.5);
        c.vel.addScaledVector(c.pos, accelFactor * subDt);

        // 轻微行星引力吸附（让孩子更容易体验到有趣的撞击物理！）
        for (const body of SOLAR_SYSTEM_BODIES) {
          if (body.id === 'sun' || swallowedSetRef.current.has(body.id)) continue;
          const bPos = bodyPositionsRef.current[body.id];
          if (!bPos) continue;
          const dx = bPos.x - c.pos.x;
          const dy = bPos.y - c.pos.y;
          const dz = bPos.z - c.pos.z;
          const dSq = dx * dx + dy * dy + dz * dz;
          const hitRadius = body.radius + 0.55;

          if (dSq < hitRadius * hitRadius) {
            hitBody = body.id;
            break;
          }
          if (dSq < 42) {
            const pPull = (body.radius * 5.2) / Math.pow(dSq + 0.8, 1.5);
            c.vel.x += dx * pPull * subDt;
            c.vel.y += dy * pPull * subDt;
            c.vel.z += dz * pPull * subDt;
          }
        }

        if (hitBody) break;

        // 太阳撞击判定
        const sunRadius = SOLAR_BODY_MAP.sun.radius * (0.78 + 0.22 * Math.pow(solarMassMultiplier, 0.42));
        if (c.pos.length() < sunRadius + 0.35) {
          hitBody = 'sun';
          break;
        }

        c.pos.addScaledVector(c.vel, subDt);
      }

      if (hitBody) {
        cometsChanged = true;
        const body = SOLAR_BODY_MAP[hitBody];
        const blastColor = hitBody === 'sun' ? '#fbbf24' : body.badgeColor;
        const blastScale = hitBody === 'sun' ? 1.8 : Math.max(0.85, body.radius * 0.95);
        spawnExplosion(c.pos, blastColor, blastScale);
        audioEngine.playImpactExplosion(hitBody === 'sun' ? 1.15 : 0.9);
        onImpactEvent(hitBody, IMPACT_FUN_MESSAGES[hitBody]);
        continue;
      }

      c.trail.unshift(c.pos.clone());
      if (c.trail.length > MAX_TRAIL_POINTS) {
        c.trail.pop();
      }
      survivingComets.push(c);
    }

    if (cometsChanged) {
      cometsRef.current = survivingComets;
      setCometsState([...survivingComets]);
    }

    // 更新爆炸粒子生命周期
    if (explosionsRef.current.length > 0) {
      let expChanged = false;
      const aliveExp: ActiveExplosion[] = [];
      for (const e of explosionsRef.current) {
        e.age += rawDt;
        if (e.age < e.duration) {
          aliveExp.push(e);
        } else {
          expChanged = true;
        }
      }
      if (expChanged) {
        explosionsRef.current = aliveExp;
        setExplosionsState([...aliveExp]);
      }
    }
  });

  const handlePlanePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!slingshotMode) return;
    e.stopPropagation();
    const p = e.point.clone();
    p.y = 0;
    setAimState({ start: p, current: p.clone() });
  };

  const handlePlanePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!slingshotMode || !aimState) return;
    e.stopPropagation();
    const p = e.point.clone();
    p.y = 0;
    setAimState((prev) => (prev ? { ...prev, current: p } : null));
  };

  const handlePlanePointerUp = (e: ThreeEvent<PointerEvent>) => {
    if (!slingshotMode || !aimState) return;
    e.stopPropagation();
    const pull = aimState.start.clone().sub(aimState.current);
    const pullLen = Math.min(pull.length(), 22);
    if (pullLen >= 0.6) {
      const vel = pull.normalize().multiplyScalar(pullLen * (1.25 + slingshotPower * 0.25));
      launchComet(aimState.start, vel);
    }
    setAimState(null);
  };

  return (
    <group>
      {/* 弹弓模式下激活的不可见黄道面触控接收层 */}
      {slingshotMode && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0, 0]}
          onPointerDown={handlePlanePointerDown}
          onPointerMove={handlePlanePointerMove}
          onPointerUp={handlePlanePointerUp}
          onPointerLeave={() => setAimState(null)}
        >
          <planeGeometry args={[280, 280]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* 弹弓蓄力指示器与重力弯曲预测轨道 */}
      {aimState && (
        <group>
          <mesh position={aimState.start}>
            <sphereGeometry args={[0.42, 16, 16]} />
            <meshBasicMaterial color={[2.5, 2.0, 0.8]} toneMapped={false} />
          </mesh>
          <mesh position={aimState.current}>
            <ringGeometry args={[0.45, 0.65, 24]} />
            <meshBasicMaterial color="#fbbf24" side={THREE.DoubleSide} />
          </mesh>
          {elasticLineObj && <primitive object={elasticLineObj} />}
          {previewLineObj && <primitive object={previewLineObj} />}
        </group>
      )}

      {/* 飞行中的彗星 */}
      {cometsState.map((c) => (
        <CometVisual key={c.id} comet={c} />
      ))}

      {/* 撞击粒子爆炸与冲击波 */}
      {explosionsState.map((exp) => (
        <ExplosionVisual key={exp.id} explosion={exp} />
      ))}
    </group>
  );
};
