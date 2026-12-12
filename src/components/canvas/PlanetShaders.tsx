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

/* ============================================================================
 * 5. 气态巨行星高清流体大气着色器（木星 & 土星专属）
 *    - 融合 NASA 贴图与 GPU 无限分辨率 Domain-Warped 流体湍流云丝
 *    - 放大 5 倍依然清晰锐利、云带真实缓慢剪力翻涌 + 太阳光真实昼夜阴影
 * ============================================================================ */
const gasGiantFragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uIsJupiter;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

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
      p *= 2.08;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(-vWorldPos);
    float ndotl = dot(N, L);

    // 经纬度风带差速剪切流动（赤道与中高纬反向流动，形成真实漩涡丝带）
    float lat = vUv.y;
    float bandShear = sin(lat * 26.0) * 0.012;
    float flow = uTime * (0.008 + abs(sin(lat * 14.0)) * 0.012) * sign(sin(lat * 18.0));

    vec2 pWarp = vec2(vUv.x * 16.0 + flow * 6.0, lat * 24.0);
    float w1 = fbm(pWarp);
    float w2 = fbm(pWarp * 2.3 + vec2(w1 * 1.9, -w1 * 1.4));

    vec2 warpedUv = vec2(
      fract(vUv.x + (w2 - 0.5) * (uIsJupiter > 0.5 ? 0.018 : 0.009) + bandShear),
      clamp(vUv.y + (w1 - 0.5) * (uIsJupiter > 0.5 ? 0.014 : 0.006), 0.002, 0.998)
    );

    vec3 baseCol = texture2D(uMap, warpedUv).rgb;

    // 叠加无限分辨率细密云带与丝绸微纹理，彻底消除低清贴图糊感
    if (uIsJupiter > 0.5) {
      float fineBands = 0.5 + 0.5 * sin(lat * 95.0 + w1 * 5.2 + w2 * 3.0);
      float eddies = smoothstep(0.35, 0.78, w2);
      vec3 cream = vec3(0.95, 0.89, 0.78);
      vec3 rust = vec3(0.76, 0.36, 0.18);
      vec3 micro = mix(rust, cream, fineBands * 0.65 + eddies * 0.35);
      baseCol = mix(baseCol, baseCol * (0.78 + micro * 0.48), 0.45);
    } else {
      // 土星高雅丝绸条纹 + 北极淡青色微晕
      float silk = 0.5 + 0.5 * sin(lat * 110.0 + w1 * 2.5);
      baseCol = baseCol * (0.9 + silk * 0.2);
      float northPolar = smoothstep(0.86, 0.98, lat);
      baseCol = mix(baseCol, vec3(0.45, 0.68, 0.78), northPolar * 0.48);
    }

    // 真实行星漫反射 + 柔和边缘大气散射
    float lit = smoothstep(-0.18, 0.12, ndotl) * max(ndotl, 0.0) * 1.15 + 0.08;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
    vec3 rimCol = uIsJupiter > 0.5 ? vec3(0.95, 0.75, 0.52) : vec3(0.98, 0.88, 0.62);
    vec3 finalCol = baseCol * lit + rimCol * fresnel * smoothstep(-0.15, 0.4, ndotl) * 0.32;

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export const GasGiantHDMesh: React.FC<{
  radius: number;
  segments: number;
  map: THREE.Texture;
  isJupiter: boolean;
  isPaused: boolean;
  onClick: () => void;
  spinRef: React.RefObject<THREE.Mesh>;
}> = ({ radius, segments, map, isJupiter, isPaused, onClick, spinRef }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uMap: { value: map },
      uTime: { value: 0 },
      uIsJupiter: { value: isJupiter ? 1.0 : 0.0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (matRef.current) matRef.current.uniforms.uMap.value = map;
  }, [map]);

  useFrame((_, delta) => {
    if (matRef.current && !isPaused) {
      matRef.current.uniforms.uTime.value += Math.min(delta, 0.05);
    }
  });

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
        fragmentShader={gasGiantFragmentShader}
        uniforms={uniforms}
      />
    </mesh>
  );
};

/* ============================================================================
 * 6. 冰巨星 4K 级无限分辨率程序化流体着色器（海王星 & 天王星专属，告别低清小图）
 * ============================================================================ */
const iceGiantFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uIsNeptune;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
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
    float v = 0.0; float a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.1; a *= 0.5; }
    return v;
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(-vWorldPos);
    float ndotl = dot(N, L);

    float lat = vUv.y;
    float turb = fbm(vec2(vUv.x * 12.0 - uTime * 0.05, lat * 16.0));
    float band = 0.5 + 0.5 * sin((lat + turb * 0.05) * 38.0);

    vec3 col;
    if (uIsNeptune > 0.5) {
      vec3 deepBlue = vec3(0.10, 0.24, 0.68);
      vec3 royalBlue = vec3(0.22, 0.52, 0.96);
      col = mix(deepBlue, royalBlue, band * 0.72 + turb * 0.28);

      // 标志性“大黑斑”超音速反气旋风暴
      vec2 dSpot = vec2((fract(vUv.x - uTime * 0.008) - 0.38) / 0.085, (lat - 0.56) / 0.055);
      float spotMask = exp(-dot(dSpot, dSpot) * 1.8);
      col = mix(col, vec3(0.04, 0.11, 0.42), spotMask * 0.75);

      // 高空亮白色甲烷卷云丝带
      float cirrus = fbm(vec2(vUv.x * 24.0 - uTime * 0.09, lat * 42.0));
      float whiteStreak = smoothstep(0.68, 0.84, cirrus) * (1.0 - abs(lat - 0.5) * 1.4);
      col = mix(col, vec3(0.88, 0.96, 1.0), clamp(whiteStreak, 0.0, 0.85));
    } else {
      // 天王星丝滑薄荷青蓝冰云
      vec3 cyanDeep = vec3(0.36, 0.78, 0.88);
      vec3 cyanPale = vec3(0.68, 0.93, 0.97);
      col = mix(cyanDeep, cyanPale, band * 0.55 + turb * 0.25 + smoothstep(0.6, 1.0, lat) * 0.35);
    }

    float lit = smoothstep(-0.18, 0.12, ndotl) * max(ndotl, 0.0) * 1.15 + 0.09;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    vec3 rim = uIsNeptune > 0.5 ? vec3(0.35, 0.68, 1.0) : vec3(0.55, 0.95, 1.0);
    gl_FragColor = vec4(col * lit + rim * fresnel * smoothstep(-0.1, 0.45, ndotl) * 0.45, 1.0);
  }
`;

export const IceGiantHDMesh: React.FC<{
  radius: number;
  segments: number;
  isNeptune: boolean;
  isPaused: boolean;
  onClick: () => void;
  spinRef: React.RefObject<THREE.Mesh>;
}> = ({ radius, segments, isNeptune, isPaused, onClick, spinRef }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uIsNeptune: { value: isNeptune ? 1.0 : 0.0 } }),
    [isNeptune],
  );

  useFrame((_, delta) => {
    if (matRef.current && !isPaused) {
      matRef.current.uniforms.uTime.value += Math.min(delta, 0.05);
    }
  });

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
        fragmentShader={iceGiantFragmentShader}
        uniforms={uniforms}
      />
    </mesh>
  );
};

/* ============================================================================
 * 7. 岩质行星高清微表面凹凸着色器（火星 / 月球 / 水星 / 冥王星）
 *    - 贴图 + 高度梯度实时法线立体浮雕 + 高频岩石微粒细节，拉近看山谷陨石坑刀刻般立体！
 * ============================================================================ */
const rockyVertexShader = /* glsl */ `
  uniform sampler2D uBumpMap;
  uniform float uHasBump;
  uniform float uDispScale;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    float h = uHasBump > 0.5 ? (texture2D(uBumpMap, uv).r - 0.5) : 0.0;
    vec3 displaced = position + normal * h * uDispScale;
    vec4 wp = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const rockyFragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uBumpMap;
  uniform float uHasBump;
  uniform float uIsMars;
  uniform float uReliefStrength;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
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
    vec3 geoN = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(-vWorldPos);

    vec3 baseCol = texture2D(uMap, vUv).rgb;

    // 1. 高频程序化砂岩微颗粒（放大贴脸也不模糊）
    float microGrain = noise(vUv * 260.0) * 0.5 + noise(vUv * 520.0) * 0.5;
    baseCol *= (0.88 + microGrain * 0.24);

    // 2. 通过屏幕空间导数计算锐利立体浮雕法线（斜阳照射陨石坑/峡谷阴影极其立体）
    vec3 N = geoN;
    float hCenter = uHasBump > 0.5
      ? texture2D(uBumpMap, vUv).r
      : dot(baseCol, vec3(0.299, 0.587, 0.114));
    float hDx = dFdx(hCenter + microGrain * 0.14);
    float hDy = dFdy(hCenter + microGrain * 0.14);
    vec3 dp1 = dFdx(-V);
    vec3 dp2 = dFdy(-V);
    vec3 surfGrad = normalize(cross(dp2, geoN) * hDx + cross(geoN, dp1) * hDy + 1e-6);
    float gradMag = clamp(length(vec2(hDx, hDy)) * uReliefStrength * 45.0, 0.0, 0.72);
    N = normalize(geoN - surfGrad * gradMag);

    float ndotlGeo = dot(geoN, L);
    float ndotl = max(dot(N, L), 0.0) * smoothstep(-0.14, 0.10, ndotlGeo);

    vec3 col = baseCol * (ndotl * 1.24 + 0.065);

    // 火星专属：稀薄铁锈暖橘散射 + 极地白色干冰帽微光 + 晨昏蓝灰薄雾
    if (uIsMars > 0.5) {
      float polarIce = smoothstep(0.91, 0.985, abs(vUv.y - 0.5) * 2.0);
      col = mix(col, vec3(0.95, 0.94, 0.96) * (ndotl * 1.05 + 0.14), polarIce * 0.85);
      float fresnel = pow(1.0 - max(dot(geoN, V), 0.0), 3.1);
      float twilight = exp(-pow((ndotlGeo - 0.02) * 8.0, 2.0));
      col += vec3(0.95, 0.48, 0.25) * fresnel * smoothstep(-0.1, 0.45, ndotlGeo) * 0.36;
      col += vec3(0.35, 0.58, 0.88) * twilight * fresnel * 0.35;
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const RockyPlanetHDMesh: React.FC<{
  radius: number;
  segments: number;
  map: THREE.Texture;
  bumpMap: THREE.Texture | null;
  isMars: boolean;
  reliefStrength?: number;
  dispScale?: number;
  onClick: () => void;
  spinRef: React.RefObject<THREE.Mesh>;
}> = ({
  radius,
  segments,
  map,
  bumpMap,
  isMars,
  reliefStrength = 1.1,
  dispScale = 0.04,
  onClick,
  spinRef,
}) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uMap: { value: map },
      uBumpMap: { value: bumpMap || map },
      uHasBump: { value: bumpMap ? 1.0 : 0.0 },
      uIsMars: { value: isMars ? 1.0 : 0.0 },
      uReliefStrength: { value: reliefStrength },
      uDispScale: { value: dispScale },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (!matRef.current) return;
    matRef.current.uniforms.uMap.value = map;
    matRef.current.uniforms.uBumpMap.value = bumpMap || map;
    matRef.current.uniforms.uHasBump.value = bumpMap ? 1.0 : 0.0;
  }, [map, bumpMap]);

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
        vertexShader={rockyVertexShader}
        fragmentShader={rockyFragmentShader}
        uniforms={uniforms}
      />
    </mesh>
  );
};

/* ============================================================================
 * 8. 金星浓密翻涌硫酸云 + 云中隐约雷电闪烁着色器
 * ============================================================================ */
const venusCloudFragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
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
    float v = 0.0; float a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.1; a *= 0.5; }
    return v;
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(-vWorldPos);
    float ndotl = dot(N, L);

    // 4 天绕转一圈的超高速硫酸云 V 形漩涡
    float chevron = abs(vUv.y - 0.5) * 0.25;
    vec2 uv1 = vec2(fract(vUv.x - uTime * 0.032 + chevron), vUv.y);
    float swirl = fbm(vec2(uv1.x * 14.0, uv1.y * 12.0));
    vec3 baseCol = texture2D(uMap, vec2(fract(uv1.x + swirl * 0.02), vUv.y)).rgb;
    baseCol = mix(baseCol, vec3(0.98, 0.82, 0.48), swirl * 0.32);

    float lit = smoothstep(-0.18, 0.14, ndotl) * max(ndotl, 0.0) * 1.15 + 0.09;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);

    // 暗面硫酸云中偶发微弱闪电脉冲
    float flashSeed = noise(vec2(floor(vUv.x * 16.0), floor(vUv.y * 12.0) + floor(uTime * 3.5)));
    float lightning = smoothstep(0.965, 0.995, flashSeed) * smoothstep(0.15, -0.25, ndotl);

    vec3 col = baseCol * lit
      + vec3(1.0, 0.84, 0.45) * fresnel * smoothstep(-0.1, 0.45, ndotl) * 0.45
      + vec3(0.75, 0.88, 1.0) * lightning * 1.4;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const VenusHDMesh: React.FC<{
  radius: number;
  segments: number;
  map: THREE.Texture;
  isPaused: boolean;
  onClick: () => void;
  spinRef: React.RefObject<THREE.Mesh>;
}> = ({ radius, segments, map, isPaused, onClick, spinRef }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uMap: { value: map }, uTime: { value: 0 } }), [map]);

  useEffect(() => {
    if (matRef.current) matRef.current.uniforms.uMap.value = map;
  }, [map]);

  useFrame((_, delta) => {
    if (matRef.current && !isPaused) {
      matRef.current.uniforms.uTime.value += Math.min(delta, 0.05);
    }
  });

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
        fragmentShader={venusCloudFragmentShader}
        uniforms={uniforms}
      />
    </mesh>
  );
};

