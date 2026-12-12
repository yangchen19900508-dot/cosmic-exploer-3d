import * as THREE from 'three';
import { CelestialBodyId } from '../types/cosmos';
import { getDeviceQualityProfile } from './device';

/**
 * 程序化行星纹理生成与缓存引擎
 * 1. 零外部素材即可生成高辨识度的八大行星 + 月球 + 地球云层 + 土星/天王星光环纹理
 * 2. 自动兼容 public/assets/textures/ 下的外部高清贴图热替换
 */

const textureCache = new Map<string, THREE.Texture>();

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix: number, iy: number, seed: number): number {
  let n = ix * 374761393 + iy * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function smoothNoise2D(x: number, y: number, periodX: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const x0 = ((ix % periodX) + periodX) % periodX;
  const x1 = (x0 + 1) % periodX;

  const a = hash2D(x0, iy, seed);
  const b = hash2D(x1, iy, seed);
  const c = hash2D(x0, iy + 1, seed);
  const d = hash2D(x1, iy + 1, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbmTileable(u: number, v: number, freqX: number, freqY: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = freqX;
  let fy = freqY;

  for (let i = 0; i < octaves; i++) {
    sum += amp * smoothNoise2D(u * fx, v * fy, fx, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatWrap = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeatWrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function drawCraters(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  count: number,
  seed: number,
  darkColor: string,
  rimColor: string,
) {
  const rand = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const cx = rand() * w;
    const cy = (0.12 + rand() * 0.76) * h;
    const r = (0.008 + Math.pow(rand(), 2.6) * 0.055) * h;

    const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    grad.addColorStop(0, darkColor);
    grad.addColorStop(0.75, darkColor);
    grad.addColorStop(0.92, rimColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function generatePlanetTexture(id: CelestialBodyId): THREE.Texture {
  const { textureWidth: w, textureHeight: h } = getDeviceQualityProfile();
  const [canvas, ctx] = createCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const lat = Math.abs(v - 0.5) * 2; // 0 赤道 -> 1 极地

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const idx = (y * w + x) * 4;
      let r = 128;
      let g = 128;
      let b = 128;

      if (id === 'mercury') {
        const n = fbmTileable(u, v, 8, 4, 4, 11);
        const detail = fbmTileable(u, v, 24, 12, 3, 29);
        const shade = 0.45 + n * 0.4 + detail * 0.15;
        r = 165 * shade;
        g = 158 * shade;
        b = 152 * shade;
      } else if (id === 'venus') {
        const swirl = fbmTileable(u + Math.sin(v * 9) * 0.06, v, 6, 4, 4, 41);
        const band = 0.5 + 0.5 * Math.sin(v * Math.PI * 10 + swirl * 4.5);
        r = lerp(205, 248, band * 0.65 + swirl * 0.35);
        g = lerp(155, 214, band * 0.6 + swirl * 0.4);
        b = lerp(78, 138, band * 0.5 + swirl * 0.3);
      } else if (id === 'earth') {
        const cont = fbmTileable(u, v, 6, 3, 5, 73);
        const detail = fbmTileable(u, v, 18, 9, 3, 107);
        const iceThreshold = 0.84 - detail * 0.08;

        if (lat > iceThreshold) {
          // 极地冰盖
          r = 236;
          g = 244;
          b = 252;
        } else if (cont > 0.52) {
          // 大陆地貌：绿洲 -> 沙漠 -> 高山
          const elev = (cont - 0.52) / 0.48;
          const desertFactor = Math.exp(-Math.pow((lat - 0.28) / 0.16, 2)) * detail;
          if (elev > 0.58) {
            r = lerp(120, 210, (elev - 0.58) / 0.42);
            g = lerp(108, 205, (elev - 0.58) / 0.42);
            b = lerp(95, 200, (elev - 0.58) / 0.42);
          } else if (desertFactor > 0.44) {
            r = lerp(188, 218, detail);
            g = lerp(164, 186, detail);
            b = lerp(105, 128, detail);
          } else {
            r = lerp(34, 92, detail);
            g = lerp(105, 152, detail);
            b = lerp(48, 72, detail);
          }
        } else {
          // 深海与浅海大陆架
          const shelf = Math.pow(Math.max(0, cont / 0.52), 4);
          r = lerp(10, 32, shelf);
          g = lerp(42, 118, shelf);
          b = lerp(108, 188, shelf);
        }
      } else if (id === 'moon') {
        const maria = fbmTileable(u, v, 4, 2, 4, 131);
        const grit = fbmTileable(u, v, 20, 10, 3, 157);
        const isMaria = maria < 0.43;
        const base = isMaria ? 115 + grit * 28 : 178 + grit * 42;
        r = base;
        g = base * 0.99;
        b = base * 0.96;
      } else if (id === 'mars') {
        const n = fbmTileable(u, v, 6, 3, 5, 181);
        const canyon = Math.abs(v - 0.52) < 0.045 && u > 0.25 && u < 0.58 ? 0.68 : 1.0;
        if (lat > 0.89 - n * 0.06) {
          r = 238;
          g = 232;
          b = 228;
        } else {
          const rust = (0.65 + n * 0.55) * canyon;
          r = Math.min(242, 204 * rust);
          g = Math.min(148, 92 * rust);
          b = Math.min(96, 56 * rust);
        }
      } else if (id === 'jupiter') {
        const turb = fbmTileable(u, v, 8, 6, 4, 211) * 0.045;
        const vv = v + turb;
        const b1 = Math.sin(vv * Math.PI * 16);
        const b2 = Math.cos(vv * Math.PI * 7.5);
        const mix = 0.5 + 0.35 * b1 + 0.15 * b2;

        r = lerp(164, 238, mix);
        g = lerp(112, 214, mix);
        b = lerp(74, 178, mix);

        // 标志性“大红斑”超级风暴
        const du = (u - 0.62) / 0.085;
        const dv = (v - 0.63) / 0.055;
        const spotDist = du * du + dv * dv;
        if (spotDist < 1) {
          const t = Math.pow(1 - spotDist, 0.7);
          const swirlRing = 0.5 + 0.5 * Math.sin(Math.sqrt(spotDist) * 14);
          r = lerp(r, 212 + swirlRing * 24, t * 0.92);
          g = lerp(g, 74 + swirlRing * 28, t * 0.92);
          b = lerp(b, 48 + swirlRing * 18, t * 0.92);
        }
      } else if (id === 'saturn') {
        const turb = fbmTileable(u, v, 6, 4, 3, 251) * 0.02;
        const band = 0.5 + 0.5 * Math.sin((v + turb) * Math.PI * 18);
        const polarDark = lat > 0.78 ? 1 - (lat - 0.78) * 1.3 : 1;
        r = lerp(196, 240, band) * polarDark;
        g = lerp(172, 218, band) * polarDark;
        b = lerp(124, 168, band) * polarDark;
      } else if (id === 'uranus') {
        const band = 0.5 + 0.5 * Math.sin(v * Math.PI * 8);
        const n = fbmTileable(u, v, 4, 2, 3, 283) * 0.12;
        r = lerp(118, 168, band * 0.7 + n);
        g = lerp(210, 238, band * 0.7 + n);
        b = lerp(224, 245, band * 0.7 + n);
      } else if (id === 'neptune') {
        const turb = fbmTileable(u, v, 8, 4, 4, 313) * 0.04;
        const band = 0.5 + 0.5 * Math.sin((v + turb) * Math.PI * 12);
        r = lerp(34, 72, band);
        g = lerp(74, 146, band);
        b = lerp(178, 248, band);

        // 大黑斑风暴
        const du = (u - 0.38) / 0.07;
        const dv = (v - 0.56) / 0.045;
        const d2 = du * du + dv * dv;
        if (d2 < 1) {
          const t = 1 - d2;
          r = lerp(r, 18, t * 0.75);
          g = lerp(g, 38, t * 0.75);
          b = lerp(b, 128, t * 0.75);
        }
        // 高空白色甲烷卷云条纹
        const streak = fbmTileable(u * 2, v * 1.2, 10, 8, 3, 337);
        if (streak > 0.73 && lat < 0.65) {
          const wt = (streak - 0.73) / 0.27;
          r = lerp(r, 220, wt * 0.7);
          g = lerp(g, 240, wt * 0.7);
          b = lerp(b, 255, wt * 0.7);
        }
      } else if (id === 'pluto') {
        const n = fbmTileable(u, v, 8, 4, 4, 419);
        r = lerp(138, 198, n);
        g = lerp(102, 158, n);
        b = lerp(88, 138, n);
        // 标志性“汤博区白色爱心冰原”
        const hx = (u - 0.52) / 0.14;
        const hy = (0.52 - v) / 0.16;
        const heart = Math.pow(hx * hx + hy * hy - 1, 3) - hx * hx * hy * hy * hy;
        if (heart < 0.15) {
          const wt = Math.max(0, Math.min(1, (0.15 - heart) * 2.2));
          r = lerp(r, 245, wt * 0.88);
          g = lerp(g, 238, wt * 0.88);
          b = lerp(b, 230, wt * 0.88);
        }
      } else {
        r = 255;
        g = 210;
        b = 110;
      }

      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, g));
      data[idx + 2] = Math.max(0, Math.min(255, b));
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  if (id === 'mercury') {
    drawCraters(ctx, w, h, 85, 501, 'rgba(65,62,60,0.45)', 'rgba(215,210,202,0.5)');
  } else if (id === 'moon') {
    drawCraters(ctx, w, h, 110, 601, 'rgba(78,78,84,0.42)', 'rgba(235,235,240,0.52)');
  } else if (id === 'mars') {
    drawCraters(ctx, w, h, 35, 701, 'rgba(110,42,26,0.32)', 'rgba(225,132,96,0.32)');
  }

  return finalizeTexture(canvas, true);
}

export function getPlanetTexture(id: CelestialBodyId): THREE.Texture {
  const key = `planet:${id}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const tex = generatePlanetTexture(id);
  textureCache.set(key, tex);
  return tex;
}

export function getEarthCloudsTexture(): THREE.Texture {
  const key = 'earth:clouds';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const { textureWidth: w, textureHeight: h } = getDeviceQualityProfile();
  const [canvas, ctx] = createCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const idx = (y * w + x) * 4;
      const n = fbmTileable(u + Math.sin(v * 6) * 0.05, v, 8, 4, 4, 909);
      const alpha = n > 0.54 ? Math.min(1, (n - 0.54) * 2.9) : 0;
      data[idx] = 248;
      data[idx + 1] = 252;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(alpha * 225);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = finalizeTexture(canvas, true);
  textureCache.set(key, tex);
  return tex;
}

export function getPlanetRingTexture(id: 'saturn' | 'uranus'): THREE.Texture {
  const key = `ring:${id}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const width = 1024;
  const [canvas, ctx] = createCanvas(width, 32);
  const img = ctx.createImageData(width, 32);
  const data = img.data;

  for (let x = 0; x < width; x++) {
    const t = x / (width - 1); // 0 = 内环 -> 1 = 外环
    let alpha = 0;
    let r = 225;
    let g = 205;
    let b = 165;

    if (id === 'saturn') {
      // 多频率精细微环带（Cassini 探测器级同心冰晶细纹）
      const fine1 = 0.5 + 0.5 * Math.sin(t * 420) * Math.cos(t * 145);
      const fine2 = 0.5 + 0.5 * Math.sin(t * 980 + 1.4);
      const micro = fine1 * 0.65 + fine2 * 0.35;

      if (t < 0.05 || t > 0.985) {
        alpha = 0;
      } else if (t < 0.22) {
        // 半透明幽暗 C 环（薄纱感）
        alpha = (0.14 + micro * 0.16) * ((t - 0.05) / 0.17);
        r = lerp(142, 178, micro);
        g = lerp(132, 162, micro);
        b = lerp(115, 138, micro);
      } else if (t < 0.61) {
        // 最宽最璀璨的 B 环（奶油金与冰白细环交替）
        const innerFade = Math.min(1, (t - 0.22) / 0.04);
        alpha = (0.68 + micro * 0.3) * innerFade;
        r = lerp(208, 248, micro);
        g = lerp(188, 232, micro);
        b = lerp(148, 198, micro);
      } else if (t < 0.675) {
        // 标志性卡西尼环缝（Cassini Division）
        alpha = 0.05 + (Math.abs(t - 0.642) < 0.008 ? 0.08 : 0);
        r = 120;
        g = 110;
        b = 98;
      } else if (t < 0.935) {
        // 外侧 A 环 + 锐利恩克环缝（Encke Gap）+ 基勒环缝
        const encke = Math.abs(t - 0.855) < 0.011 ? 0.06 : 1;
        const keeler = Math.abs(t - 0.922) < 0.004 ? 0.12 : 1;
        alpha = (0.46 + micro * 0.28) * encke * keeler;
        r = lerp(188, 228, micro);
        g = lerp(176, 214, micro);
        b = lerp(154, 188, micro);
      } else if (t > 0.955 && t < 0.972) {
        // 细丝状 F 环
        alpha = 0.38;
        r = 232;
        g = 224;
        b = 205;
      } else {
        alpha = 0.04;
      }
    } else {
      // 天王星纤细冰蓝多道环系（Epsilon 环最明显）
      const ringBand =
        (Math.abs(t - 0.22) < 0.025 ? 0.35 : 0) +
        (Math.abs(t - 0.44) < 0.02 ? 0.28 : 0) +
        (Math.abs(t - 0.66) < 0.03 ? 0.42 : 0) +
        (Math.abs(t - 0.86) < 0.045 ? 0.72 : 0);
      alpha = Math.min(0.68, ringBand);
      r = 158;
      g = 236;
      b = 250;
    }

    for (let y = 0; y < 32; y++) {
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = finalizeTexture(canvas, false);
  textureCache.set(key, tex);
  return tex;
}

/**
 * 尝试异步加载 public/assets/textures/ 下的外部高清贴图，如果存在则回调替换材质贴图
 */
export function tryLoadExternalTexture(
  fileName: string | undefined,
  onLoaded: (texture: THREE.Texture) => void,
  isLinearData = false,
): void {
  if (!fileName) return;
  const cacheKey = `ext:${fileName}:${isLinearData ? 'lin' : 'srgb'}`;
  if (textureCache.has(cacheKey)) {
    onLoaded(textureCache.get(cacheKey)!);
    return;
  }

  const loader = new THREE.TextureLoader();
  loader.load(
    `./assets/textures/${fileName}`,
    (tex) => {
      tex.colorSpace = isLinearData ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      textureCache.set(cacheKey, tex);
      onLoaded(tex);
    },
    undefined,
    () => {
      // 无外部素材时静默保持程序化纹理
    },
  );
}
