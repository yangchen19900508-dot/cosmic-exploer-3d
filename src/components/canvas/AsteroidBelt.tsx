import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getDeviceQualityProfile } from '../../utils/device';

interface AsteroidBeltProps {
  timeScale: number;
  isPaused: boolean;
  solarMassMultiplier: number;
}

interface AsteroidSeed {
  radius: number;
  angle: number;
  yOffset: number;
  speed: number;
  scale: [number, number, number];
  rot: [number, number, number];
  rotSpeed: [number, number, number];
}

export const AsteroidBelt: React.FC<AsteroidBeltProps> = ({
  timeScale,
  isPaused,
  solarMassMultiplier,
}) => {
  const { asteroidCount } = getDeviceQualityProfile();
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const asteroids = useMemo<AsteroidSeed[]>(() => {
    const list: AsteroidSeed[] = [];
    for (let i = 0; i < asteroidCount; i++) {
      // 火星轨道(18.8) 与 木星轨道(26.8) 之间的主小行星带
      const radius = 21.3 + Math.random() * 3.1;
      const angle = Math.random() * Math.PI * 2;
      const yOffset = (Math.random() - 0.5) * 0.95;
      const speed = 0.085 + (24.5 - radius) * 0.012;
      const baseScale = 0.05 + Math.pow(Math.random(), 2.2) * 0.16;

      list.push({
        radius,
        angle,
        yOffset,
        speed,
        scale: [
          baseScale * (0.7 + Math.random() * 0.6),
          baseScale * (0.6 + Math.random() * 0.5),
          baseScale * (0.7 + Math.random() * 0.6),
        ],
        rot: [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28],
        rotSpeed: [
          (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 1.4,
        ],
      });
    }
    return list;
  }, [asteroidCount]);

  // 一次性为每颗小行星赋予略微不同的岩石灰褐色
  useEffect(() => {
    if (!meshRef.current) return;
    const color = new THREE.Color();
    for (let i = 0; i < asteroidCount; i++) {
      const l = 0.34 + Math.random() * 0.25;
      color.setHSL(0.08 + Math.random() * 0.04, 0.14 + Math.random() * 0.1, l);
      meshRef.current.setColorAt(i, color);
    }
    if (meshRef.current.instanceColor) {
      meshRef.current.instanceColor.needsUpdate = true;
    }
  }, [asteroidCount]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = isPaused ? 0 : Math.min(delta, 0.05) * timeScale;
    const gravSpeedFactor = Math.sqrt(Math.max(0.15, solarMassMultiplier));
    // 太阳引力骤降或骤增时，小行星带整体也会出现呼吸扩散/收缩效果
    const radialSpread = THREE.MathUtils.clamp(1 / Math.pow(Math.max(0.25, solarMassMultiplier), 0.16), 0.78, 1.28);

    for (let i = 0; i < asteroids.length; i++) {
      const a = asteroids[i];
      a.angle += a.speed * gravSpeedFactor * dt;
      a.rot[0] += a.rotSpeed[0] * dt;
      a.rot[1] += a.rotSpeed[1] * dt;
      a.rot[2] += a.rotSpeed[2] * dt;

      const r = a.radius * radialSpread;
      dummy.position.set(Math.cos(a.angle) * r, a.yOffset, Math.sin(a.angle) * r);
      dummy.rotation.set(a.rot[0], a.rot[1], a.rot[2]);
      dummy.scale.set(a.scale[0], a.scale[1], a.scale[2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, asteroidCount]} frustumCulled={false}>
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial roughness={0.9} metalness={0.12} />
    </instancedMesh>
  );
};
