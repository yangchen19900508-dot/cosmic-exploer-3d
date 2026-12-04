import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * 1. 电影级地球专属着色器：
 * - 白天：NASA 卫星地表 + 法线山脉浮雕 + 海洋镜面阳光反射（Specular Glint）
 * - 晨昏线：暖橙金色瑞利散射夕阳过渡带
 * - 黑夜：深邃夜色中闪烁的地球人类万家灯火（City Lights）
 */
const earthVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const earthFragmentShader = /* glsl */ `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uSpecularMap;
  uniform sampler2D uNormalMap;
  uniform float uHasNightMap;
  uniform float uHasSpecularMap;
  uniform float uHasNormalMap;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  // 屏幕空间导数构建切线空间，为球体提供高精度山脉法线凹凸
  vec3 perturbNormal(vec3 N, vec3 V, vec2 uv) {
    if (uHasNormalMap < 0.5) return N;
    vec3 mapN = texture2D(uNormalMap, uv).xyz * 2.0 - 1.0;
    mapN.xy *= 0.65;
    vec3 dp1 = dFdx(-V);
    vec3 dp2 = dFdy(-V);
    vec2 duv1 = dFdx(uv);
    vec2 duv2 = dFdy(uv);
    vec3 dp2perp = cross(dp2, N);
    vec3 dp1perp = cross(N, dp1);
    vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
    vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
    float invmax = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-6);
    mat3 TBN = mat3(T * invmax, B * invmax, N);
    return normalize(TBN * mapN);
  }

  void main() {
    vec3 geoN = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    // 太阳位于原点 (0,0,0)
    vec3 L = normalize(-vWorldPos);
    vec3 N = perturbNormal(geoN, V, vUv);

    float ndotlGeo = dot(geoN, L);
    float ndotl = max(dot(N, L), 0.0);

    vec3 dayTex = texture2D(uDayMap, vUv).rgb;
    float specMask = uHasSpecularMap > 0.5 ? texture2D(uSpecularMap, vUv).r : 0.25;

    // 海洋镜面太阳反光（Blinn-Phong）
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 42.0) * specMask * smoothstep(0.0, 0.25, ndotlGeo) * 0.85;

    // 柔和白天漫反射 + 微弱宇宙星光基底
    vec3 dayColor = dayTex * (ndotl * 1.18 + 0.055) + vec3(0.95, 0.97, 1.0) * spec;

    // 晨昏线夕阳暖红微光
    float twilight = exp(-pow((ndotlGeo - 0.03) * 7.5, 2.0));
    dayColor += vec3(0.75, 0.32, 0.10) * twilight * 0.18;

    // 大气边缘瑞利散射薄雾（仅在向阳面显现）
    float fresnel = pow(1.0 - max(dot(geoN, V), 0.0), 3.2);
    dayColor += vec3(0.24, 0.58, 1.0) * fresnel * smoothstep(-0.15, 0.45, ndotlGeo) * 0.55;

    // 黑夜侧城市璀璨灯光
    vec3 nightColor = vec3(0.0);
    if (uHasNightMap > 0.5) {
      float nightMask = smoothstep(0.12, -0.22, ndotlGeo);
      vec3 lights = texture2D(uNightMap, vUv).rgb;
      // 暖金色人类灯光增强
      nightColor = lights * vec3(1.35, 1.05, 0.65) * nightMask * 1.25;
    }

    gl_FragColor = vec4(dayColor + nightColor, 1.0);
  }
`;

interface EarthSurfaceMeshProps {
  radius: number;
  segments: number;
  dayMap: THREE.Texture;
  nightMap: THREE.Texture | null;
  specularMap: THREE.Texture | null;
  normalMap: THREE.Texture | null;
  onClick: () => void;
  spinRef: React.RefObject<THREE.Mesh>;
}

export const EarthSurfaceMesh: React.FC<EarthSurfaceMeshProps> = ({
  radius,
  segments,
  dayMap,
  nightMap,
  specularMap,
  normalMap,
  onClick,
  spinRef,
}) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uDayMap: { value: dayMap },
      uNightMap: { value: nightMap || dayMap },
      uSpecularMap: { value: specularMap || dayMap },
      uNormalMap: { value: normalMap || dayMap },
      uHasNightMap: { value: nightMap ? 1.0 : 0.0 },
      uHasSpecularMap: { value: specularMap ? 1.0 : 0.0 },
      uHasNormalMap: { value: normalMap ? 1.0 : 0.0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (!matRef.current) return;
    matRef.current.uniforms.uDayMap.value = dayMap;
    matRef.current.uniforms.uNightMap.value = nightMap || dayMap;
    matRef.current.uniforms.uSpecularMap.value = specularMap || dayMap;
    matRef.current.uniforms.uNormalMap.value = normalMap || dayMap;
    matRef.current.uniforms.uHasNightMap.value = nightMap ? 1.0 : 0.0;
    matRef.current.uniforms.uHasSpecularMap.value = specularMap ? 1.0 : 0.0;
    matRef.current.uniforms.uHasNormalMap.value = normalMap ? 1.0 : 0.0;
  }, [dayMap, nightMap, specularMap, normalMap]);

  return (
    <mesh
      ref={spinRef}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <sphereGeometry args={[radius, segments, segments]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={earthVertexShader}
        fragmentShader={earthFragmentShader}
        uniforms={uniforms}
      />
    </mesh>
  );
};

/**
 * 2. 地球方向光照云层着色器（向阳面洁白立体、背阳面自然暗隐）
 */
const cloudVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const cloudFragmentShader = /* glsl */ `
  uniform sampler2D uCloudMap;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec4 tex = texture2D(uCloudMap, vUv);
    // 兼容灰度白底云层 PNG 或 Alpha 透明云层 PNG
    float density = max(tex.a * max(tex.r, max(tex.g, tex.b)), 0.0);
    if (density < 0.04) discard;

    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(-vWorldPos);
    float ndotl = dot(N, L);
    float lit = smoothstep(-0.22, 0.35, ndotl);
    float twilight = exp(-pow((ndotl - 0.02) * 7.0, 2.0));

    vec3 col = mix(vec3(0.06, 0.09, 0.16), vec3(0.96, 0.98, 1.0), lit);
    col += vec3(0.85, 0.45, 0.18) * twilight * 0.25;

    gl_FragColor = vec4(col, density * 0.82);
  }
`;

export const EarthCloudsMesh: React.FC<{
  radius: number;
  segments: number;
  cloudMap: THREE.Texture;
  cloudsRef: React.RefObject<THREE.Mesh>;
}> = ({ radius, segments, cloudMap, cloudsRef }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uCloudMap: { value: cloudMap } }), [cloudMap]);

  useEffect(() => {
    if (matRef.current) {
      matRef.current.uniforms.uCloudMap.value = cloudMap;
    }
  }, [cloudMap]);

  return (
    <mesh ref={cloudsRef}>
      <sphereGeometry args={[radius, segments, segments]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={cloudVertexShader}
        fragmentShader={cloudFragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
};

/**
 * 3. 方向性瑞利大气散射光晕（仅在太阳照亮的边缘泛出通透大气辉光）
 */
const atmoVertexShader = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const atmoFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uSunsetColor;
  uniform float uIntensity;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(-vWorldPos);

    // BackSide 球体法线朝外，视线夹角在边缘处产生柔和光环
    float rim = pow(clamp(1.0 + dot(N, V), 0.0, 1.0), 3.4);
    float sunLit = smoothstep(-0.28, 0.55, dot(N, L));
    float sunset = exp(-pow((dot(N, L) - 0.02) * 5.0, 2.0));

    vec3 col = mix(uColor, uSunsetColor, sunset * 0.45);
    float alpha = rim * sunLit * uIntensity;
    gl_FragColor = vec4(col * 1.25, alpha);
  }
`;

export const DirectionalAtmosphere: React.FC<{
  radius: number;
  color: string;
  sunsetColor?: string;
  intensity?: number;
}> = ({ radius, color, sunsetColor = '#f97316', intensity = 0.72 }) => {
  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color(color) },
      uSunsetColor: { value: new THREE.Color(sunsetColor) },
      uIntensity: { value: intensity },
    }),
    [color, sunsetColor, intensity],
  );

  return (
    <mesh>
      <sphereGeometry args={[radius, 36, 36]} />
      <shaderMaterial
        vertexShader={atmoVertexShader}
        fragmentShader={atmoFragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        side={THREE.BackSide}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
};

/**
 * 4. 真实物理投影行星光环着色器（土星/天王星专用）：
 * 使用解析射线-球体求交，实时将星球本体的弧形阴影精准投射到光环背面！
 */
const ringVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ringFragmentShader = /* glsl */ `
  uniform sampler2D uRingMap;
  uniform vec3 uPlanetCenter;
  uniform float uPlanetRadius;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vec4 tex = texture2D(uRingMap, vec2(vUv.x, 0.5));
    float alpha = tex.a * uOpacity;
    if (alpha < 0.02) discard;

    // 计算从当前光环点指向太阳 (0,0,0) 的射线是否被行星球体遮挡
    vec3 rayOrigin = vWorldPos;
    vec3 rayDir = normalize(-vWorldPos);
    vec3 oc = rayOrigin - uPlanetCenter;
    float b = dot(oc, rayDir);
    float c = dot(oc, oc) - (uPlanetRadius * 0.995) * (uPlanetRadius * 0.995);

    float shadow = 1.0;
    if (b < 0.0) {
      // 行星位于光环与太阳之间，计算距影锥中心的距离以获得柔和半影过渡
      float perpDistSq = c - b * b;
      // perpDistSq < 0 代表完全在本影区
      shadow = smoothstep(-0.18, 0.16, perpDistSq);
      shadow = mix(0.09, 1.0, shadow);
    }

    // 冰晶环微弱前向散射增亮
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float shimmer = 0.92 + 0.16 * pow(max(dot(-rayDir, viewDir), 0.0), 3.0);

    vec3 col = tex.rgb * shadow * shimmer * 1.12;
    gl_FragColor = vec4(col, alpha);
  }
`;

interface ShadowedPlanetRingProps {
  geometry: THREE.RingGeometry;
  ringTexture: THREE.Texture;
  planetRadius: number;
  opacity: number;
  planetCenterRef: React.MutableRefObject<THREE.Vector3>;
  onClick: () => void;
}

export const ShadowedPlanetRing: React.FC<ShadowedPlanetRingProps> = ({
  geometry,
  ringTexture,
  planetRadius,
  opacity,
  planetCenterRef,
  onClick,
}) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uRingMap: { value: ringTexture },
      uPlanetCenter: { value: new THREE.Vector3() },
      uPlanetRadius: { value: planetRadius },
      uOpacity: { value: opacity },
    }),
    [ringTexture, planetRadius, opacity],
  );

  useFrame(() => {
    if (matRef.current && planetCenterRef.current) {
      matRef.current.uniforms.uPlanetCenter.value.copy(planetCenterRef.current);
    }
  });

  return (
    <mesh
      geometry={geometry}
      rotation={[-Math.PI / 2, 0, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <shaderMaterial
        ref={matRef}
        vertexShader={ringVertexShader}
        fragmentShader={ringFragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
};
