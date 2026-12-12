import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { AnyCosmicBodyId, DeepSpaceBodyId, SolarBodyId } from '../../types/cosmos';
import { SOLAR_BODY_MAP } from '../../data/solarSystemData';
import { DEEP_SPACE_MAP } from '../../data/deepSpaceData';

export type SceneScope =
  | 'solar'
  | 'galaxy-nearby'
  | 'galaxy-interior'
  | 'galaxy-group'
  | 'galaxy-web'
  | 'defense';

interface CameraControllerProps {
  sceneScope: SceneScope;
  selectedBodyId: AnyCosmicBodyId | null;
  bodyPositionsRef: React.MutableRefObject<Record<string, THREE.Vector3>>;
  slingshotMode: boolean;
  telescopeFov: number;
  cameraResetSignal: number;
}

const SCOPE_DEFAULTS: Record<SceneScope, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  solar: {
    pos: new THREE.Vector3(0, 32, 58),
    target: new THREE.Vector3(0, 0, 0),
  },
  'galaxy-nearby': {
    pos: new THREE.Vector3(0, 22, 46),
    target: new THREE.Vector3(0, 2, -6),
  },
  'galaxy-interior': {
    pos: new THREE.Vector3(0, 5.5, 19.5),
    target: new THREE.Vector3(0, 0, 0),
  },
  'galaxy-group': {
    pos: new THREE.Vector3(0, 40, 76),
    target: new THREE.Vector3(0, 2, -6),
  },
  'galaxy-web': {
    pos: new THREE.Vector3(0, 36, 98),
    target: new THREE.Vector3(0, 0, 0),
  },
  defense: {
    pos: new THREE.Vector3(1.5, 2.2, 18.5),
    target: new THREE.Vector3(1.2, 0.5, 0),
  },
};

export const CameraController: React.FC<CameraControllerProps> = ({
  sceneScope,
  selectedBodyId,
  bodyPositionsRef,
  slingshotMode,
  telescopeFov,
  cameraResetSignal,
}) => {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();

  const isTransitioningRef = useRef(false);
  const desiredOffsetRef = useRef(new THREE.Vector3(0, 32, 58));
  const lastTrackedPosRef = useRef<THREE.Vector3 | null>(null);
  const tempVec = useRef(new THREE.Vector3());
  const desiredCamPos = useRef(new THREE.Vector3());

  // 切换宇宙尺度时（太阳系 <-> 本星系群 <-> 星系内部），立即重置到对应最佳史诗视角
  useEffect(() => {
    const def = SCOPE_DEFAULTS[sceneScope];
    camera.position.copy(def.pos);
    if (controlsRef.current) {
      controlsRef.current.target.copy(def.target);
      controlsRef.current.update();
    }
    lastTrackedPosRef.current = null;
    isTransitioningRef.current = false;
  }, [sceneScope, camera]);

  // 选中任意天体（太阳系行星 或 深空星系/黑洞/星云）时平滑推进镜头
  useEffect(() => {
    if (!selectedBodyId) {
      lastTrackedPosRef.current = null;
      return;
    }

    const currentPos = bodyPositionsRef.current[selectedBodyId] || new THREE.Vector3();
    lastTrackedPosRef.current = currentPos.clone();

    if (selectedBodyId in SOLAR_BODY_MAP) {
      const body = SOLAR_BODY_MAP[selectedBodyId as SolarBodyId];
      const dist =
        selectedBodyId === 'sun'
          ? 13.5
          : Math.max(3.0, body.radius * (body.ring ? 5.1 : 4.2));

      const outward =
        currentPos.lengthSq() > 0.1
          ? currentPos.clone().normalize()
          : new THREE.Vector3(0.4, 0, 1).normalize();
      const side = new THREE.Vector3(-outward.z, 0, outward.x);
      desiredOffsetRef.current
        .copy(outward)
        .multiplyScalar(dist * 0.62)
        .addScaledVector(side, dist * 0.62)
        .add(new THREE.Vector3(0, dist * 0.4, 0));
      isTransitioningRef.current = true;
    } else if (selectedBodyId in DEEP_SPACE_MAP) {
      const deep = DEEP_SPACE_MAP[selectedBodyId as DeepSpaceBodyId];
      const d = deep.focusDistance;
      if (selectedBodyId === 'sgr_a') {
        desiredOffsetRef.current.set(0, 3.6, d);
      } else {
        desiredOffsetRef.current.set(d * 0.35, d * 0.32, d * 0.88);
      }
      isTransitioningRef.current = true;
    }
  }, [selectedBodyId, bodyPositionsRef]);

  // 手动重置全景视角
  useEffect(() => {
    if (cameraResetSignal === 0) return;
    desiredOffsetRef.current.copy(SCOPE_DEFAULTS[sceneScope].pos);
    lastTrackedPosRef.current = null;
    isTransitioningRef.current = true;
  }, [cameraResetSignal, sceneScope]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const dt = Math.min(delta, 0.05);
    const lerpAlpha = 1 - Math.exp(-dt * 4.5);

    // 星系内部望远镜平滑变焦 FOV（其他模式平滑恢复默认 45°）
    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = sceneScope === 'galaxy-interior' ? telescopeFov : 45;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-dt * 7));
        camera.updateProjectionMatrix();
      }
    }

    if (selectedBodyId && bodyPositionsRef.current[selectedBodyId]) {
      const targetPos = bodyPositionsRef.current[selectedBodyId];

      if (isTransitioningRef.current) {
        controls.target.lerp(targetPos, lerpAlpha);
        desiredCamPos.current.copy(targetPos).add(desiredOffsetRef.current);
        camera.position.lerp(desiredCamPos.current, lerpAlpha);

        if (
          camera.position.distanceTo(desiredCamPos.current) < 0.35 &&
          controls.target.distanceTo(targetPos) < 0.2
        ) {
          isTransitioningRef.current = false;
        }
      } else {
        if (lastTrackedPosRef.current) {
          tempVec.current.subVectors(targetPos, lastTrackedPosRef.current);
          camera.position.add(tempVec.current);
          controls.target.add(tempVec.current);
        }
      }
      lastTrackedPosRef.current = targetPos.clone();
    } else if (isTransitioningRef.current) {
      const def = SCOPE_DEFAULTS[sceneScope];
      controls.target.lerp(def.target, lerpAlpha);
      camera.position.lerp(def.pos, lerpAlpha);
      if (
        camera.position.distanceTo(def.pos) < 0.4 &&
        controls.target.distanceTo(def.target) < 0.25
      ) {
        isTransitioningRef.current = false;
      }
    }

    controls.update();
  });

  const disableRotate = (sceneScope === 'solar' && slingshotMode) || sceneScope === 'defense';

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableRotate={!disableRotate}
      enablePan={!disableRotate}
      enableZoom
      enableDamping
      dampingFactor={0.07}
      rotateSpeed={0.68}
      zoomSpeed={0.9}
      minDistance={sceneScope === 'galaxy-interior' ? 5.5 : 2.4}
      maxDistance={sceneScope === 'galaxy-group' || sceneScope === 'galaxy-web' ? 215 : 165}
      touches={{
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      }}
      onStart={() => {
        isTransitioningRef.current = false;
      }}
    />
  );
};
