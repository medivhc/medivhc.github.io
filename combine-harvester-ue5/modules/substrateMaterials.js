/**
 * substrateMaterials.js
 * Three.js 0.182.0 WebGPU + TSL — UE5 Substrate 多层物理材质与 UE 5.8 Toon 风格化切换
 */

import * as THREE from 'three/webgpu';
import {
  uniform,
  color,
  mix,
  smoothstep,
  positionLocal,
  float,
  clamp,
} from 'three/tsl';

export function createSubstrateMaterials() {
  const dirtUniform = uniform(0.0);
  const toonUniform = uniform(0.0);
  const beaconEmissiveUniform = uniform(0.35);
  const headlightEmissiveUniform = uniform(0.08);
  const tailLightEmissiveUniform = uniform(0.12);

  let currentDirt = 0.0;
  let toonEnabled = false;
  let toonTarget = 0.0;
  let currentLightsActive = false;
  let currentBeaconPulse = 0.0;

  const pbrWheatDustColor = color(0xc5a358);
  const toonWheatDustColor = color(0xdcb85c);
  const pbrTireDirtColor = color(0x7c6844);
  const toonTireDirtColor = color(0x9a7e4a);

  function createHeightDirtMask(minY, maxY, upperFloor = 0.12, intensity = 1.0) {
    const heightUp = smoothstep(float(minY), float(maxY), positionLocal.y);
    const lowerWeight = float(1.0).sub(heightUp);
    const shaped = lowerWeight.mul(float(1.0 - upperFloor)).add(float(upperFloor));
    return clamp(dirtUniform.mul(shaped).mul(float(intensity)), float(0.0), float(1.0));
  }

  function createToonContrastFactor(minY = -0.5, maxY = 2.5) {
    const normalizedY = clamp(
      positionLocal.y.sub(float(minY)).mul(float(1.0 / (maxY - minY))),
      float(0.0),
      float(1.0)
    );
    const midBand = smoothstep(float(0.28), float(0.42), normalizedY);
    const highBand = smoothstep(float(0.68), float(0.82), normalizedY);
    const stepped = mix(mix(float(0.74), float(1.02), midBand), float(1.18), highBand);
    return mix(float(1.0), stepped, toonUniform);
  }

  function createSubstratePaintMaterial({
    pbrHex,
    toonHex,
    baseMetalness,
    baseRoughness,
    clearcoat = 0.85,
    clearcoatRoughness = 0.18,
    dirtIntensity = 0.92,
  }) {
    const mat = new THREE.MeshPhysicalNodeMaterial({
      color: pbrHex,
      metalness: baseMetalness,
      roughness: baseRoughness,
      clearcoat,
      clearcoatRoughness,
      ior: 1.5,
      reflectivity: 0.72,
      envMapIntensity: 1.0,
    });

    const dirtMask = createHeightDirtMask(-0.35, 2.35, 0.14, dirtIntensity);
    const dustColor = mix(pbrWheatDustColor, toonWheatDustColor, toonUniform);
    const basePaintColor = mix(color(pbrHex), color(toonHex), toonUniform);
    const contrast = createToonContrastFactor(-0.4, 2.4);

    mat.colorNode = mix(basePaintColor, dustColor, dirtMask).mul(contrast);

    const pbrRoughness = mix(float(baseRoughness), float(0.92), dirtMask);
    const toonRoughness = mix(float(0.62), float(0.94), dirtMask);
    mat.roughnessNode = clamp(mix(pbrRoughness, toonRoughness, toonUniform), float(0.05), float(1.0));

    const dustAttenuation = float(1.0).sub(dirtMask.mul(float(0.92)));
    mat.metalnessNode = clamp(
      mix(float(baseMetalness), float(0.06), toonUniform).mul(dustAttenuation),
      float(0.0),
      float(1.0)
    );

    const clearcoatDirtFade = float(1.0).sub(dirtMask.mul(float(0.88)));
    mat.clearcoatNode = clamp(
      mix(float(clearcoat), float(0.12), toonUniform).mul(clearcoatDirtFade),
      float(0.0),
      float(1.0)
    );

    mat.clearcoatRoughnessNode = clamp(
      mix(mix(float(clearcoatRoughness), float(0.78), dirtMask), mix(float(0.45), float(0.85), dirtMask), toonUniform),
      float(0.04),
      float(1.0)
    );

    return mat;
  }

  const greenPaint = createSubstratePaintMaterial({
    pbrHex: 0x2a6b27, toonHex: 0x269e22, baseMetalness: 0.52, baseRoughness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.18, dirtIntensity: 0.94,
  });

  const yellowPaint = createSubstratePaintMaterial({
    pbrHex: 0xe6b31e, toonHex: 0xffd214, baseMetalness: 0.4, baseRoughness: 0.34, clearcoat: 0.85, clearcoatRoughness: 0.18, dirtIntensity: 0.9,
  });

  const darkMetal = new THREE.MeshStandardNodeMaterial({ color: 0x23272c, metalness: 0.78, roughness: 0.44 });
  {
    const dirtMask = createHeightDirtMask(-0.4, 2.0, 0.16, 0.88);
    const dustColor = mix(pbrWheatDustColor, toonWheatDustColor, toonUniform);
    const baseColor = mix(color(0x23272c), color(0x1b2330), toonUniform);
    darkMetal.colorNode = mix(baseColor, dustColor, dirtMask).mul(createToonContrastFactor(-0.4, 2.2));
    darkMetal.roughnessNode = clamp(mix(mix(float(0.44), float(0.91), dirtMask), mix(float(0.72), float(0.95), dirtMask), toonUniform), float(0.1), float(1.0));
    darkMetal.metalnessNode = clamp(mix(float(0.78), float(0.12), toonUniform).mul(float(1.0).sub(dirtMask.mul(float(0.85)))), float(0.0), float(1.0));
  }

  const chrome = new THREE.MeshPhysicalNodeMaterial({ color: 0xdce2e8, metalness: 0.96, roughness: 0.08, clearcoat: 0.6, clearcoatRoughness: 0.08 });
  {
    const dirtMask = createHeightDirtMask(-0.3, 1.8, 0.06, 0.55);
    const dustColor = mix(pbrWheatDustColor, toonWheatDustColor, toonUniform);
    chrome.colorNode = mix(mix(color(0xdce2e8), color(0xe4f1ff), toonUniform), dustColor, dirtMask).mul(createToonContrastFactor(-0.3, 2.2));
    chrome.roughnessNode = clamp(mix(mix(float(0.08), float(0.72), dirtMask), mix(float(0.32), float(0.78), dirtMask), toonUniform), float(0.05), float(1.0));
    chrome.metalnessNode = clamp(mix(float(0.96), float(0.24), toonUniform).mul(float(1.0).sub(dirtMask.mul(float(0.8)))), float(0.0), float(1.0));
  }

  const rubber = new THREE.MeshStandardNodeMaterial({ color: 0x1c1d1f, metalness: 0.02, roughness: 0.88 });
  {
    const dirtMask = createHeightDirtMask(-0.6, 1.4, 0.2, 1.0);
    const dirtColor = mix(pbrTireDirtColor, toonTireDirtColor, toonUniform);
    rubber.colorNode = mix(mix(color(0x1c1d1f), color(0x161922), toonUniform), dirtColor, dirtMask).mul(createToonContrastFactor(-0.6, 1.5));
    rubber.roughnessNode = clamp(mix(float(0.88), float(0.98), dirtMask), float(0.5), float(1.0));
    rubber.metalnessNode = float(0.02);
  }

  const glass = new THREE.MeshPhysicalNodeMaterial({
    color: 0x8bb6cc, metalness: 0.08, roughness: 0.06, clearcoat: 1.0, clearcoatRoughness: 0.04, ior: 1.52, reflectivity: 0.95, transparent: true, opacity: 0.42, depthWrite: false,
  });
  {
    const glassDustMask = createHeightDirtMask(0.6, 2.6, 0.04, 0.32);
    glass.colorNode = mix(mix(color(0x8bb6cc), color(0x5ed0ff), toonUniform), mix(pbrWheatDustColor, toonWheatDustColor, toonUniform), glassDustMask);
    glass.roughnessNode = clamp(mix(mix(float(0.06), float(0.45), glassDustMask), mix(float(0.18), float(0.52), glassDustMask), toonUniform), float(0.04), float(1.0));
  }

  const warningRed = new THREE.MeshPhysicalNodeMaterial({ color: 0xc9241e, metalness: 0.25, roughness: 0.28, clearcoat: 0.75, clearcoatRoughness: 0.15 });
  {
    const dirtMask = createHeightDirtMask(-0.3, 2.0, 0.08, 0.65);
    warningRed.colorNode = mix(mix(color(0xc9241e), color(0xff221c), toonUniform), mix(pbrWheatDustColor, toonWheatDustColor, toonUniform), dirtMask).mul(createToonContrastFactor(-0.3, 2.2));
    warningRed.emissiveNode = color(0xff1e14).mul(tailLightEmissiveUniform);
  }

  const beacon = new THREE.MeshPhysicalNodeMaterial({ color: 0xff8c00, metalness: 0.05, roughness: 0.16, clearcoat: 0.9, clearcoatRoughness: 0.1, transparent: true, opacity: 0.92 });
  {
    beacon.colorNode = mix(color(0xff8c00), color(0xffb000), toonUniform);
    beacon.emissiveNode = mix(color(0xff7a00), color(0xffaa00), toonUniform).mul(beaconEmissiveUniform);
  }

  const headlight = new THREE.MeshPhysicalNodeMaterial({ color: 0xf4f7fa, metalness: 0.1, roughness: 0.12, clearcoat: 0.85, clearcoatRoughness: 0.08 });
  {
    headlight.colorNode = mix(color(0xf4f7fa), color(0xffffff), toonUniform);
    headlight.emissiveNode = mix(color(0xfff4d6), color(0xffffff), toonUniform).mul(headlightEmissiveUniform);
  }

  const grain = new THREE.MeshStandardNodeMaterial({ color: 0xd4a644, metalness: 0.0, roughness: 0.84 });
  {
    grain.colorNode = mix(color(0xd4a644), color(0xf5c230), toonUniform).mul(createToonContrastFactor(0.0, 2.2));
    grain.roughnessNode = mix(float(0.84), float(0.92), toonUniform);
  }

  const materials = { greenPaint, yellowPaint, darkMetal, chrome, rubber, glass, warningRed, beacon, headlight, grain };

  function setToonMode(enabled) {
    toonEnabled = Boolean(enabled);
    toonTarget = toonEnabled ? 1.0 : 0.0;
  }

  function update(dt = 0.016, dirtLevel = 0, beaconPulse = 0, lightsActive = false) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    const smoothFactor = safeDt > 0 ? 1.0 - Math.exp(-safeDt * 8.0) : 1.0;

    const clampedDirt = Number.isFinite(dirtLevel) ? Math.max(0.0, Math.min(1.0, dirtLevel)) : 0.0;
    currentDirt += (clampedDirt - currentDirt) * smoothFactor;
    dirtUniform.value = currentDirt;

    const nextToon = toonUniform.value + (toonTarget - toonUniform.value) * smoothFactor;
    toonUniform.value = Math.abs(toonTarget - nextToon) < 0.001 ? toonTarget : nextToon;

    const clampedPulse = Number.isFinite(beaconPulse) ? Math.max(0.0, Math.min(1.0, beaconPulse)) : 0.0;
    currentBeaconPulse = clampedPulse;
    const toonBoost = 1.0 + toonUniform.value * 0.25;
    beaconEmissiveUniform.value = (0.3 + clampedPulse * 4.7) * toonBoost;

    const lightAmount = typeof lightsActive === 'number' ? Math.max(0.0, Math.min(1.0, lightsActive)) : (lightsActive ? 1.0 : 0.0);
    currentLightsActive = lightAmount > 0.05;
    headlightEmissiveUniform.value += ((0.08 + lightAmount * 5.2) * toonBoost - headlightEmissiveUniform.value) * smoothFactor;
    tailLightEmissiveUniform.value += ((0.1 + lightAmount * 1.65) * toonBoost - tailLightEmissiveUniform.value) * smoothFactor;
  }

  function getStats() {
    return {
      materialCount: Object.keys(materials).length,
      dirtLevel: Number(dirtUniform.value.toFixed(3)),
      toonMode: toonEnabled,
      lightsActive: currentLightsActive,
    };
  }

  return { materials, update, setToonMode, getStats };
}
