export interface DeviceQualityProfile {
  isTouchDevice: boolean;
  isIPadOrIOS: boolean;
  dpr: [number, number];
  starCount: number;
  asteroidCount: number;
  textureWidth: number;
  textureHeight: number;
  bloomMipmapBlur: boolean;
  bloomIntensity: number;
  enablePostProcessing: boolean;
  sphereSegments: number;
  trailLength: number;
  prominenceCount: number;
}

let cachedProfile: DeviceQualityProfile | null = null;

export function getDeviceQualityProfile(): DeviceQualityProfile {
  if (cachedProfile) return cachedProfile;

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platform = typeof navigator !== 'undefined' ? navigator.platform : '';
  const maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;

  const isIPadOS = platform === 'MacIntel' && maxTouchPoints > 1;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || isIPadOS;
  const isTouchDevice =
    isIOS ||
    maxTouchPoints > 0 ||
    (typeof window !== 'undefined' && 'ontouchstart' in window);

  if (isTouchDevice) {
    cachedProfile = {
      isTouchDevice: true,
      isIPadOrIOS: isIOS,
      dpr: [1, 1.85],
      starCount: 2800,
      asteroidCount: 520,
      textureWidth: 1024,
      textureHeight: 512,
      bloomMipmapBlur: false,
      bloomIntensity: 0,
      enablePostProcessing: false,
      sphereSegments: 64,
      trailLength: 76,
      prominenceCount: 5,
    };
  } else {
    cachedProfile = {
      isTouchDevice: false,
      isIPadOrIOS: false,
      dpr: [1, 2],
      starCount: 5600,
      asteroidCount: 1000,
      textureWidth: 2048,
      textureHeight: 1024,
      bloomMipmapBlur: true,
      bloomIntensity: 0.9,
      enablePostProcessing: true,
      sphereSegments: 80,
      trailLength: 105,
      prominenceCount: 8,
    };
  }

  return cachedProfile;
}
