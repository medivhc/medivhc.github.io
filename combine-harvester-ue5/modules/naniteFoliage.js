/**
 * naniteFoliage.js
 * Three.js 0.182.0 WebGPU + TSL — UE5 Nanite Foliage 风格 3 级 LOD 麦田与起伏地形系统
 */

import * as THREE from 'three/webgpu';
import {
  positionLocal,
  positionWorld,
  time,
  sin,
  cos,
  vec3,
  float,
  uniform,
  length,
  clamp,
  sub,
  max,
} from 'three/tsl';

const FIELD_FLAT_HALF_EXTENT = 42.0;
const HILL_TRANSITION_WIDTH = 45.0;

/**
 * 纯函数地形高度：麦田中心柔和起伏 [-0.52m, +0.72m]，外围平滑过渡为丘陵
 */
export function getTerrainHeight(x, z) {
  const wave1 = Math.sin(x * 0.035) * Math.cos(z * 0.032) * 0.34;
  const wave2 = Math.sin((x + z) * 0.055 + 0.7) * 0.18;
  const wave3 = Math.cos(x * 0.085 - z * 0.065) * 0.10;
  const centerHeight = wave1 + wave2 + wave3 + 0.10;

  const excessX = Math.max(0.0, Math.abs(x) - FIELD_FLAT_HALF_EXTENT);
  const excessZ = Math.max(0.0, Math.abs(z) - FIELD_FLAT_HALF_EXTENT);
  const outDist = Math.hypot(excessX, excessZ);

  if (outDist <= 0.0) return centerHeight;

  const t = Math.min(1.0, outDist / HILL_TRANSITION_WIDTH);
  const hillBlend = t * t * (3.0 - 2.0 * t);

  const hillPrimary = Math.sin(x * 0.022 + 0.4) * Math.cos(z * 0.019 - 0.3) * 4.2;
  const hillSecondary = Math.sin(x * 0.048 - z * 0.041 + 1.1) * 1.6;
  return centerHeight + hillBlend * (hillPrimary + hillSecondary + 2.6);
}

function hash2D(i, j) {
  const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function buildGeometryFromArrays(positions, colors) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function pushTriangle(positions, colors, p0, p1, p2, c0, c1, c2) {
  positions.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
  colors.push(c0[0], c0[1], c0[2], c1[0], c1[1], c1[2], c2[0], c2[1], c2[2]);
}

function pushQuad(positions, colors, p0, p1, p2, p3, c0, c1, c2, c3) {
  pushTriangle(positions, colors, p0, p1, p2, c0, c1, c2);
  pushTriangle(positions, colors, p0, p2, p3, c0, c2, c3);
}

function lerpColor3(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

const COL_ROOT = [0.56, 0.52, 0.24];
const COL_STEM = [0.88, 0.76, 0.30];
const COL_EAR = [1.0, 0.86, 0.36];
const COL_TIP = [1.0, 0.92, 0.50];

function createWheatHighGeometry() {
  const positions = [];
  const colors = [];
  const bladeSegments = 4;
  const bladeHeight = 1.18;
  const bladeBaseHalfW = 0.055;

  for (let b = 0; b < 2; b++) {
    const angle = b * (Math.PI * 0.5);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const bendSign = b === 0 ? 1.0 : -1.0;

    for (let s = 0; s < bladeSegments; s++) {
      const t0 = s / bladeSegments;
      const t1 = (s + 1) / bladeSegments;
      const y0 = t0 * bladeHeight;
      const y1 = t1 * bladeHeight;
      const w0 = bladeBaseHalfW * (1.0 - t0 * 0.78);
      const w1 = bladeBaseHalfW * (1.0 - t1 * 0.78);
      const arch0 = t0 * t0 * 0.07 * bendSign;
      const arch1 = t1 * t1 * 0.07 * bendSign;

      const p0 = [-w0 * cosA + arch0 * sinA, y0, -w0 * sinA - arch0 * cosA];
      const p1 = [w0 * cosA + arch0 * sinA, y0, w0 * sinA - arch0 * cosA];
      const p2 = [w1 * cosA + arch1 * sinA, y1, w1 * sinA - arch1 * cosA];
      const p3 = [-w1 * cosA + arch1 * sinA, y1, -w1 * sinA - arch1 * cosA];
      const c0 = lerpColor3(COL_ROOT, COL_STEM, t0);
      const c1 = lerpColor3(COL_ROOT, COL_STEM, t1);
      pushQuad(positions, colors, p0, p1, p2, p3, c0, c0, c1, c1);
    }
  }

  const earY0 = 0.92, earY1 = 1.12, earY2 = 1.32, earY3 = 1.48;
  const earR0 = 0.018, earR1 = 0.056, earR2 = 0.046, earLeanX = 0.04;
  for (let k = 0; k < 4; k++) {
    const a0 = k * Math.PI * 0.5 + Math.PI * 0.25;
    const a1 = (k + 1) * Math.PI * 0.5 + Math.PI * 0.25;
    const c0x = Math.cos(a0), c0z = Math.sin(a0);
    const c1x = Math.cos(a1), c1z = Math.sin(a1);

    const b0 = [c0x * earR0, earY0, c0z * earR0];
    const b1 = [c1x * earR0, earY0, c1z * earR0];
    const m0 = [c0x * earR1 + earLeanX * 0.35, earY1, c0z * earR1];
    const m1 = [c1x * earR1 + earLeanX * 0.35, earY1, c1z * earR1];
    const u0 = [c0x * earR2 + earLeanX * 0.75, earY2, c0z * earR2];
    const u1 = [c1x * earR2 + earLeanX * 0.75, earY2, c1z * earR2];
    const tip = [earLeanX, earY3, 0.0];

    pushQuad(positions, colors, b0, b1, m1, m0, COL_STEM, COL_STEM, COL_EAR, COL_EAR);
    pushQuad(positions, colors, m0, m1, u1, u0, COL_EAR, COL_EAR, COL_EAR, COL_EAR);
    pushTriangle(positions, colors, u0, u1, tip, COL_EAR, COL_EAR, COL_TIP);
  }
  return buildGeometryFromArrays(positions, colors);
}

function createWheatMedGeometry() {
  const positions = [];
  const colors = [];
  const segs = 2, hMax = 1.24, baseW = 0.06;

  for (let b = 0; b < 2; b++) {
    const angle = b * Math.PI * 0.5;
    const cosA = Math.cos(angle), sinA = Math.sin(angle);
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs, t1 = (s + 1) / segs;
      const y0 = t0 * hMax, y1 = t1 * hMax;
      const w0 = baseW * (1.0 - t0 * 0.72), w1 = baseW * (1.0 - t1 * 0.72);
      pushQuad(
        positions, colors,
        [-w0 * cosA, y0, -w0 * sinA], [w0 * cosA, y0, w0 * sinA],
        [w1 * cosA, y1, w1 * sinA], [-w1 * cosA, y1, -w1 * sinA],
        lerpColor3(COL_ROOT, COL_STEM, t0), lerpColor3(COL_ROOT, COL_STEM, t0),
        lerpColor3(COL_ROOT, COL_EAR, t1), lerpColor3(COL_ROOT, COL_EAR, t1)
      );
    }
  }

  const earBot = [0.0, 0.96, 0.0], earTop = [0.03, 1.46, 0.0], earMidY = 1.22, earR = 0.056;
  for (let k = 0; k < 4; k++) {
    const a0 = k * Math.PI * 0.5 + Math.PI * 0.25;
    const a1 = (k + 1) * Math.PI * 0.5 + Math.PI * 0.25;
    const m0 = [Math.cos(a0) * earR + 0.014, earMidY, Math.sin(a0) * earR];
    const m1 = [Math.cos(a1) * earR + 0.014, earMidY, Math.sin(a1) * earR];
    pushTriangle(positions, colors, earBot, m1, m0, COL_STEM, COL_EAR, COL_EAR);
    pushTriangle(positions, colors, m0, m1, earTop, COL_EAR, COL_EAR, COL_TIP);
  }
  return buildGeometryFromArrays(positions, colors);
}

function createWheatLowGeometry() {
  const positions = [];
  const colors = [];
  const wBot = 0.068, wTop = 0.048;
  for (let b = 0; b < 2; b++) {
    const angle = b * Math.PI * 0.5;
    const cosA = Math.cos(angle), sinA = Math.sin(angle);
    pushQuad(
      positions, colors,
      [-wBot * cosA, 0.0, -wBot * sinA], [wBot * cosA, 0.0, wBot * sinA],
      [wTop * cosA, 1.44, wTop * sinA], [-wTop * cosA, 1.44, -wTop * sinA],
      COL_ROOT, COL_ROOT, COL_EAR, COL_EAR
    );
  }
  return buildGeometryFromArrays(positions, colors);
}

export function createNaniteWheatSystem(scene, config = {}) {
  const {
    fieldWidth = 84,
    fieldDepth = 84,
    cols = 160,
    rows = 160,
    chunksX = 8,
    chunksZ = 8,
    lodHighDistance = 28,
    lodMedDistance = 58,
    lodHysteresis = 2.0,
    windStrength = 0.9,
    headerPushRadius = 4.2,
  } = config;

  const totalStalks = cols * rows;
  const halfW = fieldWidth * 0.5;
  const halfD = fieldDepth * 0.5;
  const cellW = fieldWidth / cols;
  const cellD = fieldDepth / rows;

  const STUBBLE_HEIGHT = 0.14;
  const HEADER_HALF_DEPTH = 0.9;

  // TSL Uniforms + MeshLambertNodeMaterial
  const windUniform = uniform(windStrength);
  const harvesterPosUniform = uniform(new THREE.Vector3(0, -100, 0));
  const headerPushRadiusUniform = uniform(headerPushRadius);

  const material = new THREE.MeshLambertNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  const localY = max(positionLocal.y, float(0.0));
  const bendWeight = localY.mul(localY).mul(float(0.5));

  // a) GPU 实时风浪
  const phasePrimary = positionWorld.x.mul(0.16).add(positionWorld.z.mul(0.11)).add(time.mul(2.35));
  const phaseSecondary = positionWorld.x.mul(-0.09).add(positionWorld.z.mul(0.22)).add(time.mul(1.65));
  const gustEnvelope = sin(positionWorld.x.mul(0.045).add(time.mul(0.75))).mul(0.35).add(0.85);

  const windDispX = sin(phasePrimary).mul(0.18).add(cos(phaseSecondary).mul(0.07)).mul(gustEnvelope).mul(windUniform).mul(bendWeight);
  const windDispZ = cos(phasePrimary.mul(0.85)).mul(0.12).add(sin(phaseSecondary).mul(0.05)).mul(gustEnvelope).mul(windUniform).mul(bendWeight);
  const windDispY = sin(phasePrimary).mul(0.5).add(0.5).mul(windUniform).mul(bendWeight).mul(-0.04);

  // b) 收割机割台实时物理拨倒交互
  const deltaX = sub(positionWorld.x, harvesterPosUniform.x);
  const deltaZ = sub(positionWorld.z, harvesterPosUniform.z);
  const flatDelta = vec3(deltaX, float(0.0), deltaZ);
  const distToHeader = length(flatDelta);
  const safeDist = max(distToHeader, float(0.001));
  const safeRadius = max(headerPushRadiusUniform, float(0.001));

  const pushLinear = clamp(sub(float(1.0), distToHeader.div(safeRadius)), float(0.0), float(1.0));
  const pushStrength = pushLinear.mul(pushLinear);

  const pushDispX = deltaX.div(safeDist).mul(pushStrength).mul(0.75).mul(bendWeight);
  const pushDispZ = deltaZ.div(safeDist).mul(pushStrength).mul(0.75).mul(bendWeight);
  const pushDispY = pushStrength.mul(bendWeight).mul(-0.55);

  material.positionNode = positionLocal.add(
    vec3(windDispX.add(pushDispX), windDispY.add(pushDispY), windDispZ.add(pushDispZ))
  );

  const geoHigh = createWheatHighGeometry();
  const geoMed = createWheatMedGeometry();
  const geoLow = createWheatLowGeometry();

  const rootGroup = new THREE.Group();
  rootGroup.name = 'NaniteWheatSystem';
  scene.add(rootGroup);

  const stalkX = new Float32Array(totalStalks);
  const stalkY = new Float32Array(totalStalks);
  const stalkZ = new Float32Array(totalStalks);
  const stalkScaleX = new Float32Array(totalStalks);
  const stalkScaleY = new Float32Array(totalStalks);
  const stalkScaleZ = new Float32Array(totalStalks);
  const stalkRotY = new Float32Array(totalStalks);
  const stalkTiltX = new Float32Array(totalStalks);
  const stalkTiltZ = new Float32Array(totalStalks);
  const stalkColorR = new Float32Array(totalStalks);
  const stalkColorG = new Float32Array(totalStalks);
  const stalkColorB = new Float32Array(totalStalks);

  const stalkChunkIdx = new Uint16Array(totalStalks);
  const stalkLocalIdx = new Uint16Array(totalStalks);
  const harvested = new Uint8Array(totalStalks);

  const totalChunks = chunksX * chunksZ;
  const chunkCounts = new Uint32Array(totalChunks);

  for (let row = 0; row < rows; row++) {
    const cz = Math.min(chunksZ - 1, Math.floor((row * chunksZ) / rows));
    for (let col = 0; col < cols; col++) {
      const cx = Math.min(chunksX - 1, Math.floor((col * chunksX) / cols));
      const idx = row * cols + col;
      const cIdx = cz * chunksX + cx;

      const r1 = hash2D(col, row);
      const r2 = hash2D(col + 37.3, row + 19.7);
      const r3 = hash2D(col + 91.1, row + 63.9);
      const r4 = hash2D(col + 153.7, row + 11.3);

      const x = -halfW + (col + 0.18 + r1 * 0.64) * cellW;
      const z = -halfD + (row + 0.18 + r2 * 0.64) * cellD;
      const y = getTerrainHeight(x, z);

      stalkX[idx] = x;
      stalkY[idx] = y;
      stalkZ[idx] = z;
      stalkScaleX[idx] = 0.88 + r3 * 0.30;
      stalkScaleY[idx] = 0.88 + r4 * 0.34;
      stalkScaleZ[idx] = 0.88 + r2 * 0.30;
      stalkRotY[idx] = (r1 - 0.5) * 0.35;
      stalkTiltX[idx] = (r2 - 0.5) * 0.12;
      stalkTiltZ[idx] = (r3 - 0.5) * 0.12;

      const tone = 0.90 + r4 * 0.16;
      stalkColorR[idx] = Math.min(1.0, tone);
      stalkColorG[idx] = Math.min(1.0, (0.94 + (r1 - 0.5) * 0.08) * tone);
      stalkColorB[idx] = Math.min(1.0, (0.86 + (r2 - 0.5) * 0.10) * tone);

      stalkChunkIdx[idx] = cIdx;
      stalkLocalIdx[idx] = chunkCounts[cIdx];
      chunkCounts[cIdx]++;
    }
  }

  const chunks = new Array(totalChunks);
  for (let cz = 0; cz < chunksZ; cz++) {
    for (let cx = 0; cx < chunksX; cx++) {
      const cIdx = cz * chunksX + cx;
      const count = chunkCounts[cIdx];
      const meshHigh = new THREE.InstancedMesh(geoHigh, material, count);
      const meshMed = new THREE.InstancedMesh(geoMed, material, count);
      const meshLow = new THREE.InstancedMesh(geoLow, material, count);

      meshHigh.receiveShadow = true;
      meshMed.receiveShadow = true;
      meshHigh.visible = false;
      meshMed.visible = true;
      meshLow.visible = false;

      rootGroup.add(meshHigh, meshMed, meshLow);

      const centerX = -halfW + ((cx + 0.5) / chunksX) * fieldWidth;
      const centerZ = -halfD + ((cz + 0.5) / chunksZ) * fieldDepth;
      chunks[cIdx] = {
        index: cIdx,
        count,
        center: new THREE.Vector3(centerX, getTerrainHeight(centerX, centerZ), centerZ),
        meshHigh,
        meshMed,
        meshLow,
        currentLod: 1,
        minX: Infinity, minY: Infinity, minZ: Infinity,
        maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity,
        dirty: false,
      };
    }
  }

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  function writeStalkTransform(idx, isStubble) {
    const cIdx = stalkChunkIdx[idx];
    const lIdx = stalkLocalIdx[idx];
    const chunk = chunks[cIdx];

    dummy.position.set(stalkX[idx], stalkY[idx], stalkZ[idx]);
    if (isStubble) {
      dummy.rotation.set(0.0, stalkRotY[idx], 0.0);
      dummy.scale.set(stalkScaleX[idx], STUBBLE_HEIGHT, stalkScaleZ[idx]);
      tmpColor.setRGB(stalkColorR[idx] * 0.42, stalkColorG[idx] * 0.37, stalkColorB[idx] * 0.26);
    } else {
      dummy.rotation.set(stalkTiltX[idx], stalkRotY[idx], stalkTiltZ[idx]);
      dummy.scale.set(stalkScaleX[idx], stalkScaleY[idx], stalkScaleZ[idx]);
      tmpColor.setRGB(stalkColorR[idx], stalkColorG[idx], stalkColorB[idx]);
    }
    dummy.updateMatrix();

    chunk.meshHigh.setMatrixAt(lIdx, dummy.matrix);
    chunk.meshMed.setMatrixAt(lIdx, dummy.matrix);
    chunk.meshLow.setMatrixAt(lIdx, dummy.matrix);

    chunk.meshHigh.setColorAt(lIdx, tmpColor);
    chunk.meshMed.setColorAt(lIdx, tmpColor);
    chunk.meshLow.setColorAt(lIdx, tmpColor);
  }

  for (let idx = 0; idx < totalStalks; idx++) {
    writeStalkTransform(idx, false);
    const c = chunks[stalkChunkIdx[idx]];
    if (stalkX[idx] < c.minX) c.minX = stalkX[idx];
    if (stalkX[idx] > c.maxX) c.maxX = stalkX[idx];
    if (stalkY[idx] < c.minY) c.minY = stalkY[idx];
    if (stalkY[idx] > c.maxY) c.maxY = stalkY[idx];
    if (stalkZ[idx] < c.minZ) c.minZ = stalkZ[idx];
    if (stalkZ[idx] > c.maxZ) c.maxZ = stalkZ[idx];
  }

  for (let cIdx = 0; cIdx < totalChunks; cIdx++) {
    const chunk = chunks[cIdx];
    const box = new THREE.Box3(
      new THREE.Vector3(chunk.minX - 0.9, chunk.minY - 0.2, chunk.minZ - 0.9),
      new THREE.Vector3(chunk.maxX + 0.9, chunk.maxY + 1.8, chunk.maxZ + 0.9)
    );
    const sphere = new THREE.Sphere();
    box.getBoundingSphere(sphere);

    [chunk.meshHigh, chunk.meshMed, chunk.meshLow].forEach((mesh) => {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.boundingBox = box.clone();
      mesh.boundingSphere = sphere.clone();
      mesh.frustumCulled = true;
    });
  }

  let harvestedCount = 0;
  let lodHighCount = 0;
  let lodMedCount = totalStalks;
  let lodLowCount = 0;
  const tmpCamPos = new THREE.Vector3();
  const touchedChunks = [];

  function update(camera, options) {
    if (options) {
      if (options.windStrength !== undefined) windUniform.value = options.windStrength;
      if (options.harvesterPos) {
        const hp = options.harvesterPos;
        harvesterPosUniform.value.set(hp.x, hp.y !== undefined ? hp.y : getTerrainHeight(hp.x, hp.z), hp.z);
      }
      if (options.headerPushRadius !== undefined) headerPushRadiusUniform.value = options.headerPushRadius;
    }

    if (!camera) return;
    if (typeof camera.getWorldPosition === 'function') camera.getWorldPosition(tmpCamPos);
    else if (camera.position) tmpCamPos.copy(camera.position);
    else tmpCamPos.set(camera.x, camera.y, camera.z);

    let high = 0, med = 0, low = 0;
    for (let i = 0; i < totalChunks; i++) {
      const chunk = chunks[i];
      const dist = tmpCamPos.distanceTo(chunk.center);
      const prevLod = chunk.currentLod;
      let nextLod = prevLod;

      if (prevLod === 0) {
        if (dist > lodMedDistance + lodHysteresis) nextLod = 2;
        else if (dist > lodHighDistance + lodHysteresis) nextLod = 1;
      } else if (prevLod === 1) {
        if (dist < lodHighDistance - lodHysteresis) nextLod = 0;
        else if (dist > lodMedDistance + lodHysteresis) nextLod = 2;
      } else {
        if (dist < lodHighDistance - lodHysteresis) nextLod = 0;
        else if (dist < lodMedDistance - lodHysteresis) nextLod = 1;
      }

      if (nextLod !== prevLod) {
        chunk.currentLod = nextLod;
        chunk.meshHigh.visible = nextLod === 0;
        chunk.meshMed.visible = nextLod === 1;
        chunk.meshLow.visible = nextLod === 2;
      }

      if (nextLod === 0) high += chunk.count;
      else if (nextLod === 1) med += chunk.count;
      else low += chunk.count;
    }

    lodHighCount = high;
    lodMedCount = med;
    lodLowCount = low;
  }

  function harvestAtHeader(pos, yaw, headerWidth, active) {
    if (!pos) return 0;
    const py = pos.y !== undefined ? pos.y : getTerrainHeight(pos.x, pos.z);
    harvesterPosUniform.value.set(pos.x, py, pos.z);
    if (!active || headerWidth <= 0) return 0;

    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const halfHeaderW = headerWidth * 0.5;
    const halfHeaderD = HEADER_HALF_DEPTH;

    const aabbHalfX = Math.abs(rx) * halfHeaderW + Math.abs(fx) * halfHeaderD + cellW;
    const aabbHalfZ = Math.abs(rz) * halfHeaderW + Math.abs(fz) * halfHeaderD + cellD;

    const minCol = Math.max(0, Math.floor((pos.x - aabbHalfX + halfW) / cellW));
    const maxCol = Math.min(cols - 1, Math.floor((pos.x + aabbHalfX + halfW) / cellW));
    const minRow = Math.max(0, Math.floor((pos.z - aabbHalfZ + halfD) / cellD));
    const maxRow = Math.min(rows - 1, Math.floor((pos.z + aabbHalfZ + halfD) / cellD));

    if (minCol > maxCol || minRow > maxRow) return 0;

    let frameHarvested = 0;
    touchedChunks.length = 0;

    for (let row = minRow; row <= maxRow; row++) {
      const rowBase = row * cols;
      for (let col = minCol; col <= maxCol; col++) {
        const idx = rowBase + col;
        if (harvested[idx]) continue;

        const dx = stalkX[idx] - pos.x;
        const dz = stalkZ[idx] - pos.z;
        const localRight = dx * rx + dz * rz;
        const localFwd = dx * fx + dz * fz;

        if (Math.abs(localRight) <= halfHeaderW && Math.abs(localFwd) <= halfHeaderD) {
          harvested[idx] = 1;
          writeStalkTransform(idx, true);
          frameHarvested++;
          const c = chunks[stalkChunkIdx[idx]];
          if (!c.dirty) {
            c.dirty = true;
            touchedChunks.push(c);
          }
        }
      }
    }

    if (frameHarvested > 0) {
      harvestedCount += frameHarvested;
      for (let i = 0; i < touchedChunks.length; i++) {
        const c = touchedChunks[i];
        c.dirty = false;
        c.meshHigh.instanceMatrix.needsUpdate = true;
        c.meshMed.instanceMatrix.needsUpdate = true;
        c.meshLow.instanceMatrix.needsUpdate = true;
        if (c.meshHigh.instanceColor) c.meshHigh.instanceColor.needsUpdate = true;
        if (c.meshMed.instanceColor) c.meshMed.instanceColor.needsUpdate = true;
        if (c.meshLow.instanceColor) c.meshLow.instanceColor.needsUpdate = true;
      }
    }
    return frameHarvested;
  }

  function reset() {
    harvested.fill(0);
    harvestedCount = 0;
    for (let idx = 0; idx < totalStalks; idx++) {
      writeStalkTransform(idx, false);
    }
    for (let i = 0; i < totalChunks; i++) {
      const c = chunks[i];
      c.meshHigh.instanceMatrix.needsUpdate = true;
      c.meshMed.instanceMatrix.needsUpdate = true;
      c.meshLow.instanceMatrix.needsUpdate = true;
      if (c.meshHigh.instanceColor) c.meshHigh.instanceColor.needsUpdate = true;
      if (c.meshMed.instanceColor) c.meshMed.instanceColor.needsUpdate = true;
      if (c.meshLow.instanceColor) c.meshLow.instanceColor.needsUpdate = true;
    }
  }

  function getStats() {
    return {
      totalStalks,
      harvestedCount,
      lodHigh: lodHighCount,
      lodMed: lodMedCount,
      lodLow: lodLowCount,
    };
  }

  return { update, harvestAtHeader, reset, getStats };
}
