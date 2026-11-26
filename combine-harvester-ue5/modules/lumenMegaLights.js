/**
 * lumenMegaLights.js
 * Three.js 0.182.0 WebGPU — UE5 Lumen Lite 动态全局光照 + MegaLights 多光源 + FSSS 大气散射
 */

import * as THREE from 'three/webgpu';

const DEFAULT_TIME_OF_DAY = 16.8;
const SKY_RADIUS = 420;
const SHADOW_MAP_SIZE = 2048;
const SHADOW_FRUSTUM_HALF = 44;
const NIGHT_MORNING_CUTOFF = 6.5;
const NIGHT_EVENING_CUTOFF = 18.2;

const ATMOSPHERE_KEYFRAMES = [
  {
    hour: 0.0, zenith: 0x040814, horizon: 0x0b162c, ground: 0x070a12, fogColor: 0x091324, fogDensity: 0.0046,
    sunColor: 0x8fb4ff, sunIntensity: 0.55, hemiSky: 0x1a2d54, hemiGround: 0x0d1018, hemiIntensity: 0.42,
    bouncePrimary: 0x263552, bounceSecondary: 0x182238, bounceIntensity: 0.35, fsssColor: 0x2a4578, fsssStrength: 0.16,
  },
  {
    hour: 5.0, zenith: 0x0d1633, horizon: 0x3b2c4a, ground: 0x141118, fogColor: 0x2d243b, fogDensity: 0.0054,
    sunColor: 0xff8c66, sunIntensity: 0.5, hemiSky: 0x4b426b, hemiGround: 0x261d18, hemiIntensity: 0.48,
    bouncePrimary: 0x6b4735, bounceSecondary: 0x323452, bounceIntensity: 0.45, fsssColor: 0xd46a5e, fsssStrength: 0.35,
  },
  {
    hour: 6.3, zenith: 0x3a5d9c, horizon: 0xf7a48a, ground: 0x5c472e, fogColor: 0xeb9e84, fogDensity: 0.0058,
    sunColor: 0xffae73, sunIntensity: 2.1, hemiSky: 0xf5b89e, hemiGround: 0x8a6434, hemiIntensity: 0.78,
    bouncePrimary: 0xe69f4c, bounceSecondary: 0x998ab8, bounceIntensity: 1.15, fsssColor: 0xffb38a, fsssStrength: 0.82,
  },
  {
    hour: 9.0, zenith: 0x2674d6, horizon: 0x9fd0f5, ground: 0x8c703b, fogColor: 0x9ec8eb, fogDensity: 0.0029,
    sunColor: 0xfff1d6, sunIntensity: 3.1, hemiSky: 0x99cbff, hemiGround: 0xb58e45, hemiIntensity: 0.95,
    bouncePrimary: 0xf0be59, bounceSecondary: 0x8fbce6, bounceIntensity: 1.35, fsssColor: 0xfff2d1, fsssStrength: 0.45,
  },
  {
    hour: 12.0, zenith: 0x1962c7, horizon: 0x8cc7f7, ground: 0x9c7f43, fogColor: 0x96c7f0, fogDensity: 0.0022,
    sunColor: 0xfff9eb, sunIntensity: 3.6, hemiSky: 0xa8d4ff, hemiGround: 0xc79e4a, hemiIntensity: 1.05,
    bouncePrimary: 0xf7c963, bounceSecondary: 0x99c9f5, bounceIntensity: 1.5, fsssColor: 0xfff7e3, fsssStrength: 0.32,
  },
  {
    hour: 15.2, zenith: 0x2867bd, horizon: 0xc7d6e3, ground: 0x947338, fogColor: 0xc9cfc8, fogDensity: 0.0031,
    sunColor: 0xffe0ad, sunIntensity: 3.0, hemiSky: 0xb8d1eb, hemiGround: 0xbd8d3c, hemiIntensity: 0.92,
    bouncePrimary: 0xf5b449, bounceSecondary: 0x94b1d4, bounceIntensity: 1.45, fsssColor: 0xffcf87, fsssStrength: 0.58,
  },
  {
    hour: 16.8, zenith: 0x263f73, horizon: 0xf5843d, ground: 0x704a20, fogColor: 0xe68443, fogDensity: 0.0052,
    sunColor: 0xff8d3b, sunIntensity: 2.85, hemiSky: 0xff9f5c, hemiGround: 0x9e6722, hemiIntensity: 0.85,
    bouncePrimary: 0xff9d36, bounceSecondary: 0x806a99, bounceIntensity: 1.65, fsssColor: 0xff9b42, fsssStrength: 1.0,
  },
  {
    hour: 18.1, zenith: 0x18254f, horizon: 0xd9573b, ground: 0x3b2416, fogColor: 0x9e493b, fogDensity: 0.0058,
    sunColor: 0xff5a2b, sunIntensity: 1.25, hemiSky: 0xb5594c, hemiGround: 0x4d3019, hemiIntensity: 0.6,
    bouncePrimary: 0xc45e29, bounceSecondary: 0x3c3e6b, bounceIntensity: 0.8, fsssColor: 0xff6b3d, fsssStrength: 0.85,
  },
  {
    hour: 19.4, zenith: 0x091126, horizon: 0x26294a, ground: 0x10111a, fogColor: 0x1b2038, fogDensity: 0.0048,
    sunColor: 0x8cb0ff, sunIntensity: 0.52, hemiSky: 0x28365e, hemiGround: 0x14151f, hemiIntensity: 0.45,
    bouncePrimary: 0x314063, bounceSecondary: 0x1b243d, bounceIntensity: 0.4, fsssColor: 0x4b4370, fsssStrength: 0.25,
  },
  {
    hour: 24.0, zenith: 0x040814, horizon: 0x0b162c, ground: 0x070a12, fogColor: 0x091324, fogDensity: 0.0046,
    sunColor: 0x8fb4ff, sunIntensity: 0.55, hemiSky: 0x1a2d54, hemiGround: 0x0d1018, hemiIntensity: 0.42,
    bouncePrimary: 0x263552, bounceSecondary: 0x182238, bounceIntensity: 0.35, fsssColor: 0x2a4578, fsssStrength: 0.16,
  },
];

function normalizeTime(timeOfDay) {
  const numeric = Number.isFinite(timeOfDay) ? timeOfDay : DEFAULT_TIME_OF_DAY;
  return ((numeric % 24) + 24) % 24;
}

function smoothstep01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function formatTimeLabel(timeOfDay) {
  const t = normalizeTime(timeOfDay);
  const hours = Math.floor(t);
  const minutes = Math.floor((t - hours) * 60);
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');

  let phase = '深夜';
  if (t >= 5.0 && t < 6.5) phase = '清晨';
  else if (t >= 6.5 && t < 10.5) phase = '上午';
  else if (t >= 10.5 && t < 14.5) phase = '正午';
  else if (t >= 14.5 && t < 16.2) phase = '午后';
  else if (t >= 16.2 && t < 18.2) phase = '黄金日落';
  else if (t >= 18.2 && t < 19.6) phase = '黄昏';
  return `${hh}:${mm} ${phase}`;
}

function createRadialGlowTexture(stops, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) grad.addColorStop(offset, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createVolumetricConeTexture(width = 64, height = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const vGrad = ctx.createLinearGradient(0, 0, 0, height);
  vGrad.addColorStop(0.0, 'rgba(255,255,255,0.85)');
  vGrad.addColorStop(0.18, 'rgba(255,255,255,0.45)');
  vGrad.addColorStop(0.55, 'rgba(255,255,255,0.14)');
  vGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function sampleAtmosphere(timeOfDay, out, scratchA, scratchB) {
  const t = normalizeTime(timeOfDay);
  let k0 = ATMOSPHERE_KEYFRAMES[0];
  let k1 = ATMOSPHERE_KEYFRAMES[ATMOSPHERE_KEYFRAMES.length - 1];

  for (let i = 0; i < ATMOSPHERE_KEYFRAMES.length - 1; i++) {
    const cur = ATMOSPHERE_KEYFRAMES[i];
    const next = ATMOSPHERE_KEYFRAMES[i + 1];
    if (t >= cur.hour && t <= next.hour) {
      k0 = cur;
      k1 = next;
      break;
    }
  }

  const f = smoothstep01((t - k0.hour) / Math.max(1e-5, k1.hour - k0.hour));
  const lerpColor = (hexA, hexB, target) => {
    scratchA.setHex(hexA);
    scratchB.setHex(hexB);
    target.copy(scratchA).lerp(scratchB, f);
  };

  lerpColor(k0.zenith, k1.zenith, out.zenith);
  lerpColor(k0.horizon, k1.horizon, out.horizon);
  lerpColor(k0.ground, k1.ground, out.ground);
  lerpColor(k0.fogColor, k1.fogColor, out.fogColor);
  lerpColor(k0.sunColor, k1.sunColor, out.sunColor);
  lerpColor(k0.hemiSky, k1.hemiSky, out.hemiSky);
  lerpColor(k0.hemiGround, k1.hemiGround, out.hemiGround);
  lerpColor(k0.bouncePrimary, k1.bouncePrimary, out.bouncePrimary);
  lerpColor(k0.bounceSecondary, k1.bounceSecondary, out.bounceSecondary);
  lerpColor(k0.fsssColor, k1.fsssColor, out.fsssColor);

  out.fogDensity = THREE.MathUtils.lerp(k0.fogDensity, k1.fogDensity, f);
  out.sunIntensity = THREE.MathUtils.lerp(k0.sunIntensity, k1.sunIntensity, f);
  out.hemiIntensity = THREE.MathUtils.lerp(k0.hemiIntensity, k1.hemiIntensity, f);
  out.bounceIntensity = THREE.MathUtils.lerp(k0.bounceIntensity, k1.bounceIntensity, f);
  out.fsssStrength = THREE.MathUtils.lerp(k0.fsssStrength, k1.fsssStrength, f);
}

export function createLightingSystem(scene, harvesterGroup, options = {}) {
  const forwardSign = options.forwardSign === -1 ? -1 : 1;

  const skyRoot = new THREE.Group();
  skyRoot.name = 'AtmosphereSkyRoot';
  scene.add(skyRoot);

  // 1.1 顶点着色天空穹顶（WebGPU 原生兼容）
  const skyGeo = new THREE.SphereGeometry(SKY_RADIUS, 36, 24);
  const skyPosAttr = skyGeo.attributes.position;
  const skyVertexCount = skyPosAttr.count;
  const skyColors = new Float32Array(skyVertexCount * 3);
  const skyDirs = new Float32Array(skyVertexCount * 3);

  const tmpDir = new THREE.Vector3();
  for (let i = 0; i < skyVertexCount; i++) {
    tmpDir.fromBufferAttribute(skyPosAttr, i).normalize();
    skyDirs[i * 3] = tmpDir.x;
    skyDirs[i * 3 + 1] = tmpDir.y;
    skyDirs[i * 3 + 2] = tmpDir.z;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));

  const skyMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.renderOrder = -20;
  skyDome.frustumCulled = false;
  skyRoot.add(skyDome);

  // 1.2 太阳、FSSS 光晕、月亮
  const sunDiscTex = createRadialGlowTexture([
    [0.0, 'rgba(255,255,245,1.0)'],
    [0.22, 'rgba(255,244,214,0.95)'],
    [0.5, 'rgba(255,190,120,0.4)'],
    [1.0, 'rgba(255,140,60,0.0)'],
  ]);
  const sunHaloTex = createRadialGlowTexture([
    [0.0, 'rgba(255,220,160,0.55)'],
    [0.35, 'rgba(255,155,80,0.24)'],
    [0.7, 'rgba(255,110,50,0.06)'],
    [1.0, 'rgba(255,90,40,0.0)'],
  ]);
  const moonDiscTex = createRadialGlowTexture([
    [0.0, 'rgba(235,245,255,1.0)'],
    [0.32, 'rgba(195,220,255,0.85)'],
    [0.58, 'rgba(130,175,255,0.22)'],
    [1.0, 'rgba(90,130,220,0.0)'],
  ]);

  const sunDiscMat = new THREE.SpriteMaterial({
    map: sunDiscTex, color: 0xfff5dc, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const sunDisc = new THREE.Sprite(sunDiscMat);
  sunDisc.scale.set(42, 42, 1);
  sunDisc.renderOrder = -15;
  skyRoot.add(sunDisc);

  const sunHaloMat = new THREE.SpriteMaterial({
    map: sunHaloTex, color: 0xffa652, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const sunHalo = new THREE.Sprite(sunHaloMat);
  sunHalo.scale.set(165, 165, 1);
  sunHalo.renderOrder = -16;
  skyRoot.add(sunHalo);

  const moonMat = new THREE.SpriteMaterial({
    map: moonDiscTex, color: 0xd8e8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const moonSprite = new THREE.Sprite(moonMat);
  moonSprite.scale.set(28, 28, 1);
  moonSprite.renderOrder = -15;
  skyRoot.add(moonSprite);

  // 1.3 深夜星空（使用 InstancedMesh 替代 PointsMaterial，100% WebGPU 原生兼容）
  const starCount = 360;
  const starGeo = new THREE.OctahedronGeometry(0.65, 0);
  const starMat = new THREE.MeshBasicMaterial({
    color: 0xdce8ff,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    fog: false,
  });
  const starField = new THREE.InstancedMesh(starGeo, starMat, starCount);
  const starDummy = new THREE.Object3D();
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.1 + Math.random() * 0.9);
    const r = SKY_RADIUS * 0.92;
    starDummy.position.set(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
    starDummy.scale.setScalar(0.55 + Math.random() * 1.15);
    starDummy.updateMatrix();
    starField.setMatrixAt(i, starDummy.matrix);
  }
  starField.instanceMatrix.needsUpdate = true;
  starField.renderOrder = -18;
  starField.frustumCulled = false;
  skyRoot.add(starField);

  const fog = new THREE.FogExp2(0xe68443, 0.0052);
  scene.fog = fog;

  // 2. Lumen Lite 全局光照近似
  const sunLight = new THREE.DirectionalLight(0xff8d3b, 2.85);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 220;
  sunLight.shadow.camera.left = -SHADOW_FRUSTUM_HALF;
  sunLight.shadow.camera.right = SHADOW_FRUSTUM_HALF;
  sunLight.shadow.camera.top = SHADOW_FRUSTUM_HALF;
  sunLight.shadow.camera.bottom = -SHADOW_FRUSTUM_HALF;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.035;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0xff9f5c, 0x9e6722, 0.85);
  scene.add(hemiLight);

  const bounceFillPrimary = new THREE.PointLight(0xff9d36, 1.65, 58, 1.25);
  scene.add(bounceFillPrimary);

  const bounceFillSecondary = new THREE.PointLight(0x806a99, 1.1, 64, 1.25);
  scene.add(bounceFillSecondary);

  // 3. MegaLights 收割机作业照明系统
  const megaLightsRig = new THREE.Group();
  megaLightsRig.name = 'MegaLightsHarvesterRig';
  if (harvesterGroup) harvesterGroup.add(megaLightsRig);
  else scene.add(megaLightsRig);

  const coneTexture = createVolumetricConeTexture();

  function createVolumetricCone(topRadius, bottomRadius, length, colorHex, baseOpacity) {
    const geo = new THREE.CylinderGeometry(topRadius, bottomRadius, length, 18, 1, true);
    geo.translate(0, -length * 0.5, 0);
    geo.rotateX(forwardSign === 1 ? -Math.PI * 0.5 : Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({
      map: coneTexture,
      color: colorHex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 10;
    mesh.visible = false;
    return { mesh, mat, baseOpacity };
  }

  const megaLights = [];
  const workCones = [];

  // 3.a 驾驶室顶棚前照作业灯（2 盏聚光灯 + 4 道体积光锥）
  const cabSpotEntries = [
    { x: -0.72, y: 4.18, z: 3.65 * forwardSign, targetX: -2.4, targetY: 0.0, targetZ: 24.0 * forwardSign },
    { x: 0.72, y: 4.18, z: 3.65 * forwardSign, targetX: 2.4, targetY: 0.0, targetZ: 24.0 * forwardSign },
  ].map((cfg) => {
    const spot = new THREE.SpotLight(0xfff1d4, 0, 56, Math.PI * 0.28, 0.62, 1.35);
    spot.position.set(cfg.x, cfg.y, cfg.z);
    spot.target.position.set(cfg.targetX, cfg.targetY, cfg.targetZ);
    megaLightsRig.add(spot, spot.target);
    const entry = { light: spot, maxIntensity: 78.0 };
    megaLights.push(entry);
    return entry;
  });

  [
    { x: -0.78, y: 4.18, z: 3.68 * forwardSign, yaw: -0.13 * forwardSign, pitch: 0.24 * forwardSign, len: 17.0, r1: 0.13, r2: 2.5, opacity: 0.21 },
    { x: -0.26, y: 4.18, z: 3.68 * forwardSign, yaw: -0.04 * forwardSign, pitch: 0.20 * forwardSign, len: 19.0, r1: 0.13, r2: 2.8, opacity: 0.23 },
    { x: 0.26, y: 4.18, z: 3.68 * forwardSign, yaw: 0.04 * forwardSign, pitch: 0.20 * forwardSign, len: 19.0, r1: 0.13, r2: 2.8, opacity: 0.23 },
    { x: 0.78, y: 4.18, z: 3.68 * forwardSign, yaw: 0.13 * forwardSign, pitch: 0.24 * forwardSign, len: 17.0, r1: 0.13, r2: 2.5, opacity: 0.21 },
  ].forEach((spec) => {
    const cone = createVolumetricCone(spec.r1, spec.r2, spec.len, 0xfff0cc, spec.opacity);
    cone.mesh.position.set(spec.x, spec.y, spec.z);
    cone.mesh.rotation.set(spec.pitch, spec.yaw, 0);
    megaLightsRig.add(cone.mesh);
    workCones.push(cone);
  });

  // 3.b 前部割台作业补光灯
  const headerSpot = new THREE.SpotLight(0xffe8ba, 0, 28, Math.PI * 0.4, 0.72, 1.4);
  headerSpot.position.set(0.0, 2.35, 3.85 * forwardSign);
  headerSpot.target.position.set(0.0, 0.2, 8.2 * forwardSign);
  megaLightsRig.add(headerSpot, headerSpot.target);
  const headerSpotEntry = { light: headerSpot, maxIntensity: 52.0 };
  megaLights.push(headerSpotEntry);

  const headerFillPoint = new THREE.PointLight(0xffe2a8, 0, 18, 1.5);
  headerFillPoint.position.set(0.0, 1.65, 4.9 * forwardSign);
  megaLightsRig.add(headerFillPoint);
  const headerPointEntry = { light: headerFillPoint, maxIntensity: 20.0 };
  megaLights.push(headerPointEntry);

  // 3.c 顶部双旋转琥珀色警示灯动态脉冲点光
  const beaconEntries = [-0.92, 0.92].map((bx, idx) => {
    const pivot = new THREE.Group();
    pivot.position.set(bx, 4.46, 2.85 * forwardSign);
    megaLightsRig.add(pivot);

    const amberLight = new THREE.PointLight(0xff8800, 0, 20, 1.6);
    pivot.add(amberLight);

    const beamA = createVolumetricCone(0.07, 0.68, 3.2, 0xff920a, 0.3);
    const beamB = createVolumetricCone(0.07, 0.68, 3.2, 0xff920a, 0.3);
    beamB.mesh.rotation.y = Math.PI;
    pivot.add(beamA.mesh, beamB.mesh);

    const entry = {
      pivot, light: amberLight, beams: [beamA, beamB], phaseOffset: idx * Math.PI * 0.85, maxIntensity: 22.0,
    };
    megaLights.push({ light: amberLight, maxIntensity: entry.maxIntensity });
    return entry;
  });

  // 3.d 尾部红色警示尾灯
  const tailEntries = [-1.05, 1.05].map((tx) => {
    const tailLight = new THREE.PointLight(0xff1e1e, 0, 12, 1.7);
    tailLight.position.set(tx, 2.65, -4.25 * forwardSign);
    megaLightsRig.add(tailLight);

    const tailCone = createVolumetricCone(0.08, 0.8, 3.0, 0xff2222, 0.22);
    tailCone.mesh.position.set(tx, 2.65, -4.28 * forwardSign);
    tailCone.mesh.rotation.set(0.16 * forwardSign, Math.PI, 0);
    megaLightsRig.add(tailCone.mesh);
    workCones.push(tailCone);

    const entry = { light: tailLight, maxIntensity: 11.0 };
    megaLights.push(entry);
    return entry;
  });

  const atmo = {
    zenith: new THREE.Color(), horizon: new THREE.Color(), ground: new THREE.Color(),
    fogColor: new THREE.Color(), sunColor: new THREE.Color(), hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(), bouncePrimary: new THREE.Color(), bounceSecondary: new THREE.Color(),
    fsssColor: new THREE.Color(), fogDensity: 0.0052, sunIntensity: 2.85,
    hemiIntensity: 0.85, bounceIntensity: 1.65, fsssStrength: 1.0,
  };

  const scratchColorA = new THREE.Color();
  const scratchColorB = new THREE.Color();
  const vertexColorTmp = new THREE.Color();
  const sunDir = new THREE.Vector3();
  const moonDir = new THREE.Vector3();
  const primaryLightDir = new THREE.Vector3();
  const vehicleCenter = new THREE.Vector3();

  let currentTime = DEFAULT_TIME_OF_DAY;
  let lastSkyUpdateTime = -999;
  let lightBlend = 0;
  let lightsActive = false;
  let beaconPhase = 0;
  let activeLightCount = 0;

  const allSceneLights = [
    sunLight, hemiLight, bounceFillPrimary, bounceFillSecondary,
    ...megaLights.map((m) => m.light),
  ];

  function updateSkyDomeVertices() {
    const colorAttr = skyGeo.attributes.color;
    const arr = colorAttr.array;
    for (let i = 0; i < skyVertexCount; i++) {
      const dx = skyDirs[i * 3], dy = skyDirs[i * 3 + 1], dz = skyDirs[i * 3 + 2];
      if (dy >= 0) vertexColorTmp.copy(atmo.horizon).lerp(atmo.zenith, Math.pow(dy, 0.55));
      else vertexColorTmp.copy(atmo.horizon).lerp(atmo.ground, Math.pow(-dy, 0.65));

      const sunDot = Math.max(0, dx * sunDir.x + dy * sunDir.y + dz * sunDir.z);
      const glow = (Math.pow(sunDot, 5.0) * 0.42 + Math.pow(sunDot, 32.0) * 0.68 + Math.exp(-Math.abs(dy) * 7.5) * 0.22) * atmo.fsssStrength;

      arr[i * 3] = Math.min(1.5, vertexColorTmp.r + atmo.fsssColor.r * glow);
      arr[i * 3 + 1] = Math.min(1.5, vertexColorTmp.g + atmo.fsssColor.g * glow);
      arr[i * 3 + 2] = Math.min(1.5, vertexColorTmp.b + atmo.fsssColor.b * glow);
    }
    colorAttr.needsUpdate = true;
  }

  function update(dt = 0.016, timeOfDay = DEFAULT_TIME_OF_DAY, vehiclePos = null, vehicleYaw = 0, isPaused = false, forceLightsOn = false) {
    const safeDt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0.016;
    currentTime = normalizeTime(timeOfDay);

    if (vehiclePos) vehicleCenter.set(vehiclePos.x || 0, vehiclePos.y || 0, vehiclePos.z || 0);
    else if (harvesterGroup) harvesterGroup.getWorldPosition(vehicleCenter);
    else vehicleCenter.set(0, 0, 0);

    sampleAtmosphere(currentTime, atmo, scratchColorA, scratchColorB);

    const sunAngle = ((currentTime - 6.0) / 24.0) * Math.PI * 2.0;
    sunDir.set(Math.cos(sunAngle) * 0.92, Math.sin(sunAngle), -0.39).normalize();
    moonDir.copy(sunDir).negate();

    skyRoot.position.set(vehicleCenter.x, 0, vehicleCenter.z);

    const celestialDist = SKY_RADIUS * 0.88;
    sunDisc.position.copy(sunDir).multiplyScalar(celestialDist);
    sunHalo.position.copy(sunDir).multiplyScalar(celestialDist * 0.99);
    moonSprite.position.copy(moonDir).multiplyScalar(celestialDist);

    const sunVis = smoothstep01((sunDir.y + 0.08) / 0.22);
    const moonVis = smoothstep01((moonDir.y + 0.05) / 0.25);
    const nightFactor = smoothstep01((-sunDir.y + 0.04) / 0.24);

    sunDisc.visible = sunVis > 0.005;
    sunHalo.visible = sunVis > 0.005;
    sunDiscMat.color.copy(atmo.sunColor);
    sunDiscMat.opacity = sunVis;
    sunHaloMat.color.copy(atmo.fsssColor);
    sunHaloMat.opacity = sunVis * (0.45 + atmo.fsssStrength * 0.55);

    moonSprite.visible = moonVis > 0.005;
    moonMat.opacity = moonVis * 0.9;
    starField.visible = nightFactor > 0.05;
    starMat.opacity = nightFactor * 0.9;

    if (Math.abs(currentTime - lastSkyUpdateTime) > 0.015) {
      updateSkyDomeVertices();
      lastSkyUpdateTime = currentTime;
    }

    // FSSS 雾效与背景色同步
    fog.color.copy(atmo.fogColor);
    fog.density = atmo.fogDensity;
    scene.background = atmo.fogColor;

    // Lumen Lite 主方向光（白天太阳 / 夜晚月光）+ 阴影视锥跟随收割机
    primaryLightDir.copy(sunDir.y >= -0.02 ? sunDir : moonDir);
    if (primaryLightDir.y < 0.14) primaryLightDir.y = 0.14;
    primaryLightDir.normalize();

    sunLight.color.copy(atmo.sunColor);
    sunLight.intensity = atmo.sunIntensity;
    sunLight.position.set(
      vehicleCenter.x + primaryLightDir.x * 85,
      vehicleCenter.y + primaryLightDir.y * 85,
      vehicleCenter.z + primaryLightDir.z * 85
    );
    sunLight.target.position.copy(vehicleCenter);
    sunLight.target.updateMatrixWorld();

    // 半球光 + 双地面反弹补光（近似 Lumen Lite 金黄麦田 GI）
    hemiLight.color.copy(atmo.hemiSky);
    hemiLight.groundColor.copy(atmo.hemiGround);
    hemiLight.intensity = atmo.hemiIntensity;

    bounceFillPrimary.color.copy(atmo.bouncePrimary);
    bounceFillPrimary.intensity = atmo.bounceIntensity * 14.0;
    bounceFillPrimary.position.set(
      vehicleCenter.x + primaryLightDir.x * 12,
      vehicleCenter.y + 3.2,
      vehicleCenter.z + primaryLightDir.z * 12
    );

    bounceFillSecondary.color.copy(atmo.bounceSecondary);
    bounceFillSecondary.intensity = atmo.bounceIntensity * 8.5;
    bounceFillSecondary.position.set(
      vehicleCenter.x - primaryLightDir.x * 14,
      vehicleCenter.y + 4.5,
      vehicleCenter.z - primaryLightDir.z * 14
    );

    // MegaLights 自动/手动作业照明
    const autoNight = currentTime < NIGHT_MORNING_CUTOFF || currentTime > NIGHT_EVENING_CUTOFF;
    lightsActive = Boolean(forceLightsOn || autoNight);
    const targetBlend = lightsActive ? 1.0 : 0.0;
    lightBlend += (targetBlend - lightBlend) * Math.min(1.0, safeDt * 5.0);

    cabSpotEntries.forEach((e) => { e.light.intensity = e.maxIntensity * lightBlend; });
    headerSpotEntry.light.intensity = headerSpotEntry.maxIntensity * lightBlend;
    headerPointEntry.light.intensity = headerPointEntry.maxIntensity * lightBlend;
    tailEntries.forEach((e) => { e.light.intensity = e.maxIntensity * lightBlend; });

    workCones.forEach((c) => {
      c.mesh.visible = lightBlend > 0.02;
      c.mat.opacity = c.baseOpacity * lightBlend;
    });

    // 双旋转琥珀警示灯
    if (!isPaused) beaconPhase += safeDt * 5.5;
    beaconEntries.forEach((b) => {
      b.pivot.rotation.y = beaconPhase + b.phaseOffset;
      const pulse = 0.45 + 0.55 * Math.sin(beaconPhase * 2.0 + b.phaseOffset);
      const bVis = isPaused ? 0.15 : (0.35 + lightBlend * 0.65);
      b.light.intensity = b.maxIntensity * pulse * bVis;
      b.beams.forEach((bm) => {
        bm.mesh.visible = !isPaused && lightBlend > 0.15;
        bm.mat.opacity = bm.baseOpacity * lightBlend * pulse;
      });
    });

    let count = 0;
    for (let i = 0; i < allSceneLights.length; i++) {
      if (allSceneLights[i].intensity > 0.05) count++;
    }
    activeLightCount = count;
  }

  function getStats() {
    return {
      activeLightCount,
      timeLabel: formatTimeLabel(currentTime),
      giMode: 'Lumen Lite',
      lightsActive,
    };
  }

  return { update, getStats };
}
