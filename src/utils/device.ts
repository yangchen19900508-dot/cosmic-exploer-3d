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
      dpr: [1, 1.25],
      starCount: 2400,
      asteroidCount: 450,
      textureWidth: 512,
      textureHeight: 256,
      bloomMipmapBlur: false,
      bloomIntensity: 0,
      enablePostProcessing: false,
      sphereSegments: 48,
      trailLength: 76,
      prominenceCount: 5,
    };
  } else {
    cachedProfile = {
      isTouchDevice: false,
      isIPadOrIOS: false,
      dpr: [1, 1.5],
      starCount: 5200,
      asteroidCount: 950,
      textureWidth: 1024,
      textureHeight: 512,
      bloomMipmapBlur: true,
      bloomIntensity: 0.9,
      enablePostProcessing: true,
      sphereSegments: 64,
      trailLength: 105,
      prominenceCount: 8,
    };
  }

  return cachedProfile;
}
