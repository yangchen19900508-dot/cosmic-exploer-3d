import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { DeepSpaceBodyId, GalaxyState } from '../../types/cosmos';
import { DEEP_SPACE_MAP } from '../../data/deepSpaceData';
import { getDeviceQualityProfile } from '../../utils/device';

interface CosmicWebSceneProps {
  galaxyState: GalaxyState;
  selectedBodyId: string | null;
  onSelectBody: (id: DeepSpaceBodyId) => void;
  bodyPositionsRef: React.MutableRefObject<Record<string, THREE.Vector3>>;
}

/**
 * 终极宏大宇宙场景：
 * 1. 拉尼亚凯亚超星系团（Laniakea）：十万座星系汇成的发光“宇宙羽毛”丝状流 + 标出微尘级银河系坐标
 * 2. 930 亿光年可观测宇宙网（Cosmic Web）：暗物质引力节点与发光星系纤维丝交织成宏大宇宙神经网络
 * 3. 最外圈宇宙微波背景辐射（CMB）大爆炸余晖球壳
 */
export const CosmicWebScene: React.FC<CosmicWebSceneProps> = ({
  galaxyState,
  selectedBodyId,
  onSelectBody,
  bodyPositionsRef,
}) => {
  const { isTouchDevice } = getDeviceQualityProfile();
  const rootRef = useRef<THREE.Group>(null);
  const webNodesRef = useRef<THREE.Points>(null);

  useEffect(() => {
    (['laniakea', 'cosmic_web'] as DeepSpaceBodyId[]).forEach((id) => {
      const p = DEEP_SPACE_MAP[id].position;
      bodyPositionsRef.current[id] = new THREE.Vector3(p[0], p[1], p[2]);
    });
  }, [bodyPositionsRef]);

  // 1. 生成 930 亿光年暗物质宇宙网（Voronoi 纤维丝 + 节点星系团）
  const { webLinesObj, webParticlesGeo } = useMemo(() => {
    const nodeCount = isTouchDevice ? 36 : 58;
    const nodes: THREE.Vector3[] = [];
    // 确定性伪随机生成分布均匀的星系团节点
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < nodeCount; i++) {
      const u = rand();
      const v = rand();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = 18 + Math.pow(rand(), 0.7) * 52;
      nodes.push(
        new THREE.Vector3(
          r * Math.sin(phi) * Math.cos(theta),
          r * Math.cos(phi) * 0.72,
          r * Math.sin(phi) * Math.sin(theta),
        ),
      );
    }

    // 把邻近节点用发光暗物质纤维丝连起来，并沿每根纤维撒满星系微粒
    const lineVerts: number[] = [];
    const lineCols: number[] = [];
    const pVerts: number[] = [];
    const pCols: number[] = [];

    const cNode = new THREE.Color('#fde68a');
    const cFil1 = new THREE.Color('#818cf8');
    const cFil2 = new THREE.Color('#c084fc');
    const cBlue = new THREE.Color('#38bdf8');
    const tmp = new THREE.Color();

    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      // 节点处密集星系团核心
      const clusterCount = isTouchDevice ? 22 : 42;
      for (let k = 0; k < clusterCount; k++) {
        const spread = 1.6 + rand() * 2.8;
        pVerts.push(
          a.x + (rand() - 0.5) * spread,
          a.y + (rand() - 0.5) * spread,
          a.z + (rand() - 0.5) * spread,
        );
        tmp.copy(cNode).lerp(cFil2, rand() * 0.55);
        pCols.push(tmp.r, tmp.g, tmp.b);
      }

      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dist = a.distanceTo(b);
        if (dist < 27) {
          lineVerts.push(a.x, a.y, a.z, b.x, b.y, b.z);
          lineCols.push(cFil1.r, cFil1.g, cFil1.b, cFil2.r, cFil2.g, cFil2.b);

          // 沿纤维丝撒星系光点（弯曲成自然弧丝）
          const steps = isTouchDevice ? 14 : 26;
          const midOffset = new THREE.Vector3(
            (rand() - 0.5) * 4,
            (rand() - 0.5) * 4,
            (rand() - 0.5) * 4,
          );
          for (let s = 0; s < steps; s++) {
            const t = rand();
            const inv = 1 - t;
            const bend = 4 * t * inv;
            const px = a.x * inv + b.x * t + midOffset.x * bend + (rand() - 0.5) * 1.6;
            const py = a.y * inv + b.y * t + midOffset.y * bend + (rand() - 0.5) * 1.6;
            const pz = a.z * inv + b.z * t + midOffset.z * bend + (rand() - 0.5) * 1.6;
            pVerts.push(px, py, pz);
            tmp.copy(cFil1).lerp(cBlue, rand()).lerp(cNode, Math.abs(t - 0.5) < 0.15 ? 0.1 : 0.45);
            pCols.push(tmp.r, tmp.g, tmp.b);
          }
        }
      }
    }

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
    lineGeo.setAttribute('color', new THREE.Float32BufferAttribute(lineCols, 3));
    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lines = new THREE.LineSegments(lineGeo, lineMat);

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.Float32BufferAttribute(pVerts, 3));
    pGeo.setAttribute('color', new THREE.Float32BufferAttribute(pCols, 3));

    return { webLinesObj: lines, webParticlesGeo: pGeo };
  }, [isTouchDevice]);

  // 2. 拉尼亚凯亚超星系团“发光宇宙羽毛”星流粒子
  const laniakeaGeo = useMemo(() => {
    const count = isTouchDevice ? 1400 : 2800;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const cCore = new THREE.Color('#fef08a');
    const cFlow = new THREE.Color('#38bdf8');
    const cEdge = new THREE.Color('#f472b6');
    const tmp = new THREE.Color();

    const origin = DEEP_SPACE_MAP.laniakea.position;

    for (let i = 0; i < count; i++) {
      // 7 条汇聚向巨引源的优美宇宙流羽毛枝干
      const streamIdx = i % 7;
      const baseAngle = (streamIdx / 7) * Math.PI * 2;
      const t = Math.pow(Math.random(), 0.72); // 0 巨引源核心 -> 1 外延流尾
      const len = t * 18.5;
      const curve = baseAngle + Math.sin(t * 2.8 + streamIdx) * 0.55;
      const spread = (0.35 + t * 2.4) * Math.sqrt(Math.random());

      positions[i * 3] = origin[0] + Math.cos(curve) * len + (Math.random() - 0.5) * spread;
      positions[i * 3 + 1] = origin[1] + Math.sin(t * 3.2 + streamIdx) * 2.8 + (Math.random() - 0.5) * spread;
      positions[i * 3 + 2] = origin[2] + Math.sin(curve) * len * 0.85 + (Math.random() - 0.5) * spread;

      if (t < 0.22) {
        tmp.copy(cCore).multiplyScalar(1.4);
      } else {
        tmp.copy(cFlow).lerp(cEdge, t * 0.65);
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

  useEffect(() => {
    return () => {
      webLinesObj.geometry.dispose();
      (webLinesObj.material as THREE.Material).dispose();
      webParticlesGeo.dispose();
      laniakeaGeo.dispose();
    };
  }, [webLinesObj, webParticlesGeo, laniakeaGeo]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (rootRef.current) {
      rootRef.current.rotation.y += dt * 0.015;
    }
    if (webNodesRef.current) {
      webNodesRef.current.rotation.y -= dt * 0.005;
    }
  });

  const laniPos = DEEP_SPACE_MAP.laniakea.position;
  const webPos = DEEP_SPACE_MAP.cosmic_web.position;

  return (
    <group ref={rootRef}>
      {/* 1. 930 亿光年发光宇宙网纤维与两万亿星系光点 */}
      <primitive object={webLinesObj} />
      <points ref={webNodesRef} geometry={webParticlesGeo}>
        <pointsMaterial
          size={0.48}
          vertexColors
          transparent
          opacity={0.85}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </points>

      {/* 2. 拉尼亚凯亚超星系团“宇宙羽毛”高亮聚焦区 */}
      <points geometry={laniakeaGeo}>
        <pointsMaterial
          size={0.55}
          vertexColors
          transparent
          opacity={0.95}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </points>

      {/* 巨引源温暖核心光球 + 可点击区 */}
      <mesh
        position={laniPos}
        onClick={(e) => {
          e.stopPropagation();
          onSelectBody('laniakea');
        }}
      >
        <sphereGeometry args={[3.2, 20, 20]} />
        <meshBasicMaterial
          color="#fde047"
          transparent
          opacity={0.32}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 银河系在拉尼亚凯亚羽毛边缘的微尘小红点定位 */}
      <group position={[laniPos[0] + 10.5, laniPos[1] + 1.4, laniPos[2] + 7.2]}>
        <mesh>
          <sphereGeometry args={[0.45, 16, 16]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
        {galaxyState.showLabels && (
          <Html position={[0, 1.3, 0]} center distanceFactor={65}>
            <div className="px-2.5 py-0.5 rounded-full bg-sky-500/90 border border-white text-[10px] font-extrabold text-white whitespace-nowrap shadow-lg">
              📍 我们的银河系在这里！
            </div>
          </Html>
        )}
      </group>

      {/* 3. 最外圈 930 亿光年宇宙微波背景辐射 (CMB) 大爆炸余晖球壳 */}
      <mesh>
        <sphereGeometry args={[86, 32, 32]} />
        <meshBasicMaterial
          color="#4f46e5"
          transparent
          opacity={0.08}
          wireframe
          depthWrite={false}
        />
      </mesh>

      {galaxyState.showLabels && (
        <>
          <Html position={[laniPos[0], laniPos[1] + 8.5, laniPos[2]]} center distanceFactor={72}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectBody('laniakea');
              }}
              className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap border cursor-pointer transition-all ${
                selectedBodyId === 'laniakea'
                  ? 'bg-sky-500/90 border-white text-white shadow-lg'
                  : 'bg-slate-950/85 border-sky-400/70 text-sky-100 hover:bg-sky-500/40'
              }`}
            >
              🪶 拉尼亚凯亚超星系团（5.2 亿光年）
            </button>
          </Html>
          <Html position={[webPos[0] + 12, webPos[1] + 18, webPos[2] - 8]} center distanceFactor={82}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectBody('cosmic_web');
              }}
              className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap border cursor-pointer transition-all ${
                selectedBodyId === 'cosmic_web'
                  ? 'bg-purple-500/90 border-white text-white shadow-lg'
                  : 'bg-slate-950/85 border-purple-400/70 text-purple-100 hover:bg-purple-500/40'
              }`}
            >
              🕸️ 可观测宇宙网 &amp; 大爆炸余晖（930 亿光年）
            </button>
          </Html>
        </>
      )}
    </group>
  );
};
