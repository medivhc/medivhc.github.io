/**
 * pcgWorldAndChaos.js
 * Three.js 0.182.0 WebGPU — UE5 PCG 程序化农场世界 + PVE 多形态树木 + Chaos 悬挂与 3D 物理粒子
 */

import * as THREE from 'three/webgpu';

export function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createPCGWorld(scene, getTerrainHeight, config = {}) {
  const fieldWidth = config.fieldWidth ?? 84;
  const fieldDepth = config.fieldDepth ?? 84;
  const worldRadius = config.worldRadius ?? Math.max(fieldWidth, fieldDepth) * 1.45;
  const halfFieldW = fieldWidth * 0.5;
  const halfFieldD = fieldDepth * 0.5;
  const coreExcludeX = halfFieldW + 4;
  const coreExcludeZ = halfFieldD + 4;

  const sampleHeight = (x, z) => {
    const h = typeof getTerrainHeight === 'function' ? getTerrainHeight(x, z) : 0;
    return Number.isFinite(h) ? h : 0;
  };

  const sampleSlope = (x, z, eps = 1.0) => {
    const dx = (sampleHeight(x + eps, z) - sampleHeight(x - eps, z)) / (2 * eps);
    const dz = (sampleHeight(x, z + eps) - sampleHeight(x, z - eps)) / (2 * eps);
    return Math.hypot(dx, dz);
  };

  const sampleNormal = (x, z, target = new THREE.Vector3(), eps = 1.0) => {
    const dx = (sampleHeight(x + eps, z) - sampleHeight(x - eps, z)) / (2 * eps);
    const dz = (sampleHeight(x, z + eps) - sampleHeight(x, z - eps)) / (2 * eps);
    return target.set(-dx, 1, -dz).normalize();
  };

  const isInCoreFieldZone = (x, z, extraMargin = 0) =>
    Math.abs(x) < coreExcludeX + extraMargin && Math.abs(z) < coreExcludeZ + extraMargin;

  const distanceOutsideCoreField = (x, z) => {
    const dx = Math.max(0, Math.abs(x) - coreExcludeX);
    const dz = Math.max(0, Math.abs(z) - coreExcludeZ);
    return Math.hypot(dx, dz);
  };

  let rootGroup = null;
  let disposableGeometries = [];
  let disposableMaterials = [];
  const stats = { seed: config.seed ?? 202611, treeCount: 0, baleCount: 0, buildingCount: 0 };

  const trackGeo = (geo) => { disposableGeometries.push(geo); return geo; };
  const trackMat = (mat) => { disposableMaterials.push(mat); return mat; };

  function clearWorld() {
    if (rootGroup) {
      scene.remove(rootGroup);
      rootGroup = null;
    }
    disposableGeometries.forEach((g) => g.dispose());
    disposableMaterials.forEach((m) => m.dispose());
    disposableGeometries = [];
    disposableMaterials = [];
    stats.treeCount = 0;
    stats.baleCount = 0;
    stats.buildingCount = 0;
  }

  function buildRedBarn(mats) {
    const group = new THREE.Group();
    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.6, 2.2, 16.6)), mats.concrete);
    base.position.y = -0.5;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.0, 5.4, 16.0)), mats.barnRed);
    body.position.y = 3.3;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const roofGeo = trackGeo(new THREE.BoxGeometry(6.8, 0.35, 16.8));
    const roofL = new THREE.Mesh(roofGeo, mats.roofDark);
    roofL.position.set(-2.95, 7.25, 0);
    roofL.rotation.z = 0.56;
    roofL.castShadow = true;
    const roofR = new THREE.Mesh(roofGeo, mats.roofDark);
    roofR.position.set(2.95, 7.25, 0);
    roofR.rotation.z = -0.56;
    roofR.castShadow = true;
    group.add(roofL, roofR);

    const doorFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 3.8, 0.25)), mats.trimWhite);
    doorFrame.position.set(0, 2.5, 8.05);
    const doorPanel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.9, 3.4, 0.3)), mats.barnRedDark);
    doorPanel.position.set(0, 2.5, 8.08);
    group.add(doorFrame, doorPanel);

    const cupola = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 1.4, 1.6)), mats.trimWhite);
    cupola.position.set(0, 9.2, 0);
    const cupolaRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.45, 1.0, 4)), mats.roofDark);
    cupolaRoof.rotation.y = Math.PI * 0.25;
    cupolaRoof.position.set(0, 10.35, 0);
    group.add(cupola, cupolaRoof);
    return group;
  }

  function buildSilverSilo(mats) {
    const group = new THREE.Group();
    const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.8, 4.0, 2.2, 20)), mats.concrete);
    base.position.y = -0.5;
    const tower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.4, 3.4, 11.2, 24)), mats.siloSilver);
    tower.position.y = 6.2;
    tower.castShadow = true;
    const dome = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.65, 2.7, 24)), mats.siloRing);
    dome.position.y = 13.15;
    dome.castShadow = true;
    group.add(base, tower, dome);
    return group;
  }

  function buildWoodenWindmillTower(mats) {
    const group = new THREE.Group();
    const legGeo = trackGeo(new THREE.BoxGeometry(0.34, 10.8, 0.34));
    [[-1.55, -1.55], [1.55, -1.55], [-1.55, 1.55], [1.55, 1.55]].forEach(([ox, oz]) => {
      const leg = new THREE.Mesh(legGeo, mats.woodDark);
      leg.position.set(ox * 0.78, 4.9, oz * 0.78);
      leg.rotation.z = ox > 0 ? 0.08 : -0.08;
      leg.rotation.x = oz > 0 ? -0.08 : 0.08;
      leg.castShadow = true;
      group.add(leg);
    });
    const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.35, 1.42, 2.3, 16)), mats.woodLight);
    tank.position.y = 11.0;
    tank.castShadow = true;
    const tankRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.65, 1.0, 16)), mats.roofDark);
    tankRoof.position.y = 12.65;
    group.add(tank, tankRoof);
    const bladeGeo = trackGeo(new THREE.BoxGeometry(0.42, 2.1, 0.08));
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, mats.siloSilver);
      blade.position.set(Math.cos(angle) * 1.15, 11.2 + Math.sin(angle) * 1.15, 1.85);
      blade.rotation.z = angle - Math.PI * 0.5;
      blade.rotation.y = 0.24;
      group.add(blade);
    }
    return group;
  }

  function buildPerimeterFence(root, rng, gateSide, mats) {
    const fenceHalfX = coreExcludeX + 0.6;
    const fenceHalfZ = coreExcludeZ + 0.6;
    const postPositions = [];
    const railSegments = [];

    const addEdge = (x0, z0, x1, z1, hasGate) => {
      const dist = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(2, Math.round(dist / 4.2));
      let prev = null;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        if (hasGate && Math.abs(t - 0.5) * dist < 6.2) { prev = null; continue; }
        const x = x0 + (x1 - x0) * t;
        const z = z0 + (z1 - z0) * t;
        const cur = { x, y: sampleHeight(x, z), z };
        postPositions.push(cur);
        if (prev) railSegments.push([prev, cur]);
        prev = cur;
      }
    };

    addEdge(-fenceHalfX, fenceHalfZ, fenceHalfX, fenceHalfZ, gateSide === 0);
    addEdge(fenceHalfX, -fenceHalfZ, -fenceHalfX, -fenceHalfZ, gateSide === 1);
    addEdge(fenceHalfX, fenceHalfZ, fenceHalfX, -fenceHalfZ, gateSide === 2);
    addEdge(-fenceHalfX, -fenceHalfZ, -fenceHalfX, fenceHalfZ, gateSide === 3);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const postMesh = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 1.55, 6)), mats.fenceWood, postPositions.length);
    postMesh.castShadow = true;
    for (let i = 0; i < postPositions.length; i++) {
      const p = postPositions[i];
      dummy.position.set(p.x, p.y + 0.62, p.z);
      dummy.rotation.set((rng() - 0.5) * 0.05, rng() * Math.PI * 2, (rng() - 0.5) * 0.05);
      dummy.scale.set(1, 0.94 + rng() * 0.12, 1);
      dummy.updateMatrix();
      postMesh.setMatrixAt(i, dummy.matrix);
      const s = 0.88 + rng() * 0.22;
      color.setRGB(0.55 * s, 0.39 * s, 0.24 * s);
      postMesh.setColorAt(i, color);
    }
    postMesh.instanceMatrix.needsUpdate = true;
    if (postMesh.instanceColor) postMesh.instanceColor.needsUpdate = true;
    root.add(postMesh);

    const railMesh = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(1, 0.11, 0.07)), mats.fenceWood, railSegments.length * 2);
    const dir = new THREE.Vector3(), quat = new THREE.Quaternion(), xAxis = new THREE.Vector3(1, 0, 0);
    const scaleVec = new THREE.Vector3(), posVec = new THREE.Vector3(), mat4 = new THREE.Matrix4();
    let idx = 0;
    for (let i = 0; i < railSegments.length; i++) {
      const [a, b] = railSegments[i];
      dir.set(b.x - a.x, b.y - a.y, b.z - a.z);
      const len = dir.length();
      if (len < 1e-3) continue;
      dir.divideScalar(len);
      quat.setFromUnitVectors(xAxis, dir);
      [0.55, 1.08].forEach((rh) => {
        posVec.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 + rh, (a.z + b.z) * 0.5);
        scaleVec.set(len + 0.08, 1, 1);
        mat4.compose(posVec, quat, scaleVec);
        railMesh.setMatrixAt(idx, mat4);
        const s = 0.9 + rng() * 0.18;
        color.setRGB(0.6 * s, 0.44 * s, 0.28 * s);
        railMesh.setColorAt(idx, color);
        idx++;
      });
    }
    railMesh.count = idx;
    railMesh.instanceMatrix.needsUpdate = true;
    if (railMesh.instanceColor) railMesh.instanceColor.needsUpdate = true;
    root.add(railMesh);
  }

  function regenerate(seed = 202611) {
    clearWorld();
    const numericSeed = Number.isFinite(seed) ? (seed | 0) : 202611;
    stats.seed = numericSeed;
    const rng = mulberry32(numericSeed);

    rootGroup = new THREE.Group();
    rootGroup.name = `PCGWorld_Seed_${numericSeed}`;

    const mats = {
      concrete: trackMat(new THREE.MeshStandardMaterial({ color: 0x8d8d88, roughness: 0.92, metalness: 0.05 })),
      barnRed: trackMat(new THREE.MeshStandardMaterial({ color: 0x9e2b25, roughness: 0.78, metalness: 0.04 })),
      barnRedDark: trackMat(new THREE.MeshStandardMaterial({ color: 0x76201b, roughness: 0.82, metalness: 0.04 })),
      trimWhite: trackMat(new THREE.MeshStandardMaterial({ color: 0xebe6dc, roughness: 0.72, metalness: 0.02 })),
      roofDark: trackMat(new THREE.MeshStandardMaterial({ color: 0x35383d, roughness: 0.85, metalness: 0.15 })),
      siloSilver: trackMat(new THREE.MeshStandardMaterial({ color: 0xc8cfd6, roughness: 0.34, metalness: 0.72 })),
      siloRing: trackMat(new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.42, metalness: 0.68 })),
      woodDark: trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.88, metalness: 0.02 })),
      woodLight: trackMat(new THREE.MeshStandardMaterial({ color: 0x87623d, roughness: 0.84, metalness: 0.02 })),
      fenceWood: trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.02 })),
      trunkMat: trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.02 })),
      foliageMat: trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.02 })),
      baleMat: trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.01 })),
    };

    const occupied = [];
    const isOccupied = (x, z, r) => occupied.some((o) => (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + r) ** 2);

    // 1. 农场建筑群
    const gateSide = Math.floor(rng() * 4);
    let bestHub = null;
    for (let attempt = 0; attempt < 36; attempt++) {
      const lateral = (rng() - 0.5) * (Math.min(fieldWidth, fieldDepth) * 0.65);
      const offsetOut = 18 + rng() * 14;
      let cx = 0, cz = 0, faceYaw = 0;
      if (gateSide === 0) { cx = lateral; cz = coreExcludeZ + offsetOut; faceYaw = Math.PI; }
      else if (gateSide === 1) { cx = lateral; cz = -(coreExcludeZ + offsetOut); faceYaw = 0; }
      else if (gateSide === 2) { cx = coreExcludeX + offsetOut; cz = lateral; faceYaw = -Math.PI * 0.5; }
      else { cx = -(coreExcludeX + offsetOut); cz = lateral; faceYaw = Math.PI * 0.5; }
      if (isInCoreFieldZone(cx, cz, 10)) continue;
      const score = sampleSlope(cx, cz, 2.5) * 10 + Math.abs(lateral) * 0.02;
      if (!bestHub || score < bestHub.score) bestHub = { x: cx, z: cz, yaw: faceYaw, score };
    }
    if (!bestHub) bestHub = { x: 0, z: coreExcludeZ + 20, yaw: Math.PI, score: 0 };

    const hfx = Math.sin(bestHub.yaw), hfz = Math.cos(bestHub.yaw);
    const hrx = Math.cos(bestHub.yaw), hrz = -Math.sin(bestHub.yaw);
    const placeBuilding = (mesh, lr, lb, radius, yawOff = 0) => {
      const bx = bestHub.x + hrx * lr - hfx * lb;
      const bz = bestHub.z + hrz * lr - hfz * lb;
      if (isInCoreFieldZone(bx, bz, radius + 1.5)) return;
      mesh.position.set(bx, sampleHeight(bx, bz), bz);
      mesh.rotation.y = bestHub.yaw + yawOff;
      rootGroup.add(mesh);
      occupied.push({ x: bx, z: bz, r: radius });
      stats.buildingCount++;
    };
    placeBuilding(buildRedBarn(mats), -4.5, 2.0, 10.5, (rng() - 0.5) * 0.12);
    placeBuilding(buildSilverSilo(mats), 7.8, 3.2, 5.5, rng() * Math.PI * 2);
    placeBuilding(buildWoodenWindmillTower(mats), 8.2, -7.2, 4.6, (rng() - 0.5) * 0.5);

    // 2. 围栏
    buildPerimeterFence(rootGroup, rng, gateSide, mats);

    // 3. 大干草捆
    const bales = [];
    const targetBales = 26 + Math.floor(rng() * 14);
    for (let attempt = 0; attempt < targetBales * 16 && bales.length < targetBales; attempt++) {
      const edge = Math.floor(rng() * 4);
      const bandDist = 2.4 + rng() * 8.5;
      let x = 0, z = 0;
      if (edge === 0) { x = (rng() - 0.5) * (fieldWidth + 16); z = coreExcludeZ + bandDist; }
      else if (edge === 1) { x = (rng() - 0.5) * (fieldWidth + 16); z = -(coreExcludeZ + bandDist); }
      else if (edge === 2) { x = coreExcludeX + bandDist; z = (rng() - 0.5) * (fieldDepth + 16); }
      else { x = -(coreExcludeX + bandDist); z = (rng() - 0.5) * (fieldDepth + 16); }
      if (isInCoreFieldZone(x, z, 1.8) || sampleSlope(x, z, 1.0) > 0.34 || isOccupied(x, z, 2.1)) continue;
      bales.push({ x, y: sampleHeight(x, z), z, yaw: rng() * Math.PI * 2, scale: 0.9 + rng() * 0.2 });
      occupied.push({ x, z, r: 1.9 });
    }
    if (bales.length > 0) {
      const baleGeo = trackGeo(new THREE.CylinderGeometry(0.92, 0.92, 1.65, 14));
      baleGeo.rotateZ(Math.PI * 0.5);
      const baleMesh = new THREE.InstancedMesh(baleGeo, mats.baleMat, bales.length);
      baleMesh.castShadow = true;
      baleMesh.receiveShadow = true;
      const normal = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      const alignQ = new THREE.Quaternion(), yawQ = new THREE.Quaternion(), finalQ = new THREE.Quaternion();
      const posV = new THREE.Vector3(), scaleV = new THREE.Vector3(), mat4 = new THREE.Matrix4(), color = new THREE.Color();
      bales.forEach((b, i) => {
        sampleNormal(b.x, b.z, normal, 1.0);
        alignQ.setFromUnitVectors(up, normal);
        yawQ.setFromAxisAngle(up, b.yaw);
        finalQ.multiplyQuaternions(alignQ, yawQ);
        posV.set(b.x, b.y + 0.92 * b.scale * 0.88, b.z);
        scaleV.setScalar(b.scale);
        mat4.compose(posV, finalQ, scaleV);
        baleMesh.setMatrixAt(i, mat4);
        const tone = 0.9 + rng() * 0.18;
        color.setRGB(0.84 * tone, 0.67 * tone, 0.25 * tone);
        baleMesh.setColorAt(i, color);
      });
      baleMesh.instanceMatrix.needsUpdate = true;
      if (baleMesh.instanceColor) baleMesh.instanceColor.needsUpdate = true;
      rootGroup.add(baleMesh);
      stats.baleCount = bales.length;
    }

    // 4. PVE 多形态树木（松树 + 阔叶树 + 秋色树）
    const pineTrees = [], broadTrees = [], autumnTrees = [];
    const targetTrees = 115 + Math.floor(rng() * 40);
    for (let attempt = 0; attempt < targetTrees * 14 && stats.treeCount < targetTrees; attempt++) {
      const angle = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * worldRadius;
      const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
      if (isInCoreFieldZone(x, z, 4.8)) continue;
      const slope = sampleSlope(x, z, 1.2);
      if (slope > 0.62) continue;
      if (rng() > Math.min(1.0, 0.28 + distanceOutsideCoreField(x, z) / 36)) continue;
      const treeR = 2.6 + rng() * 1.4;
      if (isOccupied(x, z, treeR)) continue;

      const entry = { x, y: sampleHeight(x, z), z, scale: 0.78 + rng() * 0.58, yaw: rng() * Math.PI * 2, tiltX: (rng() - 0.5) * 0.08, tiltZ: (rng() - 0.5) * 0.08 };
      const roll = rng();
      const pineBias = slope > 0.24 ? 0.6 : 0.36;
      if (roll < pineBias) pineTrees.push(entry);
      else if (roll < pineBias + 0.36) broadTrees.push(entry);
      else autumnTrees.push(entry);

      occupied.push({ x, z, r: treeR });
      stats.treeCount++;
    }

    const totalTrees = pineTrees.length + broadTrees.length + autumnTrees.length;
    if (totalTrees > 0) {
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();

      const trunkMesh = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 3.6, 7)), mats.trunkMat, totalTrees);
      trunkMesh.castShadow = true;
      let tIdx = 0;
      const allTrees = [...pineTrees, ...broadTrees, ...autumnTrees];
      allTrees.forEach((tr) => {
        const h = 3.6 * tr.scale;
        dummy.position.set(tr.x, tr.y + h * 0.5 - 0.2, tr.z);
        dummy.rotation.set(tr.tiltX, tr.yaw, tr.tiltZ);
        dummy.scale.setScalar(tr.scale);
        dummy.updateMatrix();
        trunkMesh.setMatrixAt(tIdx, dummy.matrix);
        const s = 0.85 + rng() * 0.25;
        color.setRGB(0.36 * s, 0.24 * s, 0.16 * s);
        trunkMesh.setColorAt(tIdx, color);
        tIdx++;
      });
      trunkMesh.instanceMatrix.needsUpdate = true;
      if (trunkMesh.instanceColor) trunkMesh.instanceColor.needsUpdate = true;
      rootGroup.add(trunkMesh);

      if (pineTrees.length > 0) {
        const pineMesh = new THREE.InstancedMesh(trackGeo(new THREE.ConeGeometry(2.3, 6.4, 8)), mats.foliageMat, pineTrees.length);
        pineMesh.castShadow = true;
        pineTrees.forEach((tr, i) => {
          dummy.position.set(tr.x, tr.y + 5.2 * tr.scale, tr.z);
          dummy.rotation.set(tr.tiltX, tr.yaw, tr.tiltZ);
          dummy.scale.setScalar(tr.scale);
          dummy.updateMatrix();
          pineMesh.setMatrixAt(i, dummy.matrix);
          const s = 0.85 + rng() * 0.3;
          color.setRGB(0.18 * s, 0.38 * s, 0.18 * s);
          pineMesh.setColorAt(i, color);
        });
        pineMesh.instanceMatrix.needsUpdate = true;
        if (pineMesh.instanceColor) pineMesh.instanceColor.needsUpdate = true;
        rootGroup.add(pineMesh);
      }

      const roundTrees = [...broadTrees, ...autumnTrees];
      if (roundTrees.length > 0) {
        const crownMesh = new THREE.InstancedMesh(trackGeo(new THREE.DodecahedronGeometry(2.35, 1)), mats.foliageMat, roundTrees.length);
        crownMesh.castShadow = true;
        roundTrees.forEach((tr, i) => {
          const isAutumn = i >= broadTrees.length;
          dummy.position.set(tr.x, tr.y + 4.8 * tr.scale, tr.z);
          dummy.rotation.set(tr.tiltX, tr.yaw, tr.tiltZ);
          dummy.scale.set(tr.scale * 1.1, tr.scale * 0.92, tr.scale * 1.1);
          dummy.updateMatrix();
          crownMesh.setMatrixAt(i, dummy.matrix);
          if (isAutumn) {
            color.setHSL(0.06 + rng() * 0.06, 0.72, 0.44 + rng() * 0.1);
          } else {
            color.setHSL(0.24 + rng() * 0.06, 0.48, 0.30 + rng() * 0.08);
          }
          crownMesh.setColorAt(i, color);
        });
        crownMesh.instanceMatrix.needsUpdate = true;
        if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;
        rootGroup.add(crownMesh);
      }
    }

    scene.add(rootGroup);
    return getStats();
  }

  function getStats() {
    return { ...stats };
  }

  regenerate(stats.seed);
  return { regenerate, getStats };
}

/**
 * UE5 Chaos 简化四轮地形贴合悬挂 + 3D 实例化物理粒子系统
 */
export function createChaosPhysics(scene, getTerrainHeight) {
  const sampleH = (x, z) => {
    const h = typeof getTerrainHeight === 'function' ? getTerrainHeight(x, z) : 0;
    return Number.isFinite(h) ? h : 0;
  };

  // 四轮弹簧阻尼状态
  const susp = { y: 0, vy: 0, pitch: 0, vPitch: 0, roll: 0, vRoll: 0, initialized: false };

  function computeSuspension(pos, yaw, speed, steer, dt) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    const sinY = Math.sin(yaw), cosY = Math.cos(yaw);

    // 前轮 (z=+1.55, x=±1.82) 与 后轮 (z=-2.55, x=±1.55) 世界坐标采样
    const hFL = sampleH(pos.x + sinY * 1.55 - cosY * 1.82, pos.z + cosY * 1.55 + sinY * 1.82);
    const hFR = sampleH(pos.x + sinY * 1.55 + cosY * 1.82, pos.z + cosY * 1.55 - sinY * 1.82);
    const hRL = sampleH(pos.x - sinY * 2.55 - cosY * 1.55, pos.z - cosY * 2.55 + sinY * 1.55);
    const hRR = sampleH(pos.x - sinY * 2.55 + cosY * 1.55, pos.z - cosY * 2.55 - sinY * 1.55);

    const targetY = (hFL + hFR + hRL + hRR) * 0.25;
    const frontAvg = (hFL + hFR) * 0.5;
    const rearAvg = (hRL + hRR) * 0.5;
    const leftAvg = (hFL + hRL) * 0.5;
    const rightAvg = (hFR + hRR) * 0.5;

    const targetPitch = -Math.atan2(frontAvg - rearAvg, 4.1);
    const steerRoll = Math.max(-0.08, Math.min(0.08, steer * speed * 0.012));
    const targetRoll = Math.atan2(leftAvg - rightAvg, 3.37) + steerRoll;

    if (!susp.initialized) {
      susp.y = targetY;
      susp.pitch = targetPitch;
      susp.roll = targetRoll;
      susp.initialized = true;
    } else {
      const k = 38.0, damp = 9.5;
      susp.vy += ((targetY - susp.y) * k - susp.vy * damp) * safeDt;
      susp.y += susp.vy * safeDt;

      susp.vPitch += ((targetPitch - susp.pitch) * k - susp.vPitch * damp) * safeDt;
      susp.pitch += susp.vPitch * safeDt;

      susp.vRoll += ((targetRoll - susp.roll) * k - susp.vRoll * damp) * safeDt;
      susp.roll += susp.vRoll * safeDt;
    }

    return { y: susp.y, pitch: susp.pitch, roll: susp.roll };
  }

  // Chaos 3D 实例化物理粒子池（支持重力、空气阻力、翻滚、地面反弹）
  function createPool(maxCount, geometry, colorHex, opacity, bounce, grow) {
    const mat = new THREE.MeshLambertMaterial({ color: colorHex, transparent: opacity < 1, opacity });
    const mesh = new THREE.InstancedMesh(geometry, mat, maxCount);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    scene.add(mesh);

    const px = new Float32Array(maxCount), py = new Float32Array(maxCount), pz = new Float32Array(maxCount);
    const vx = new Float32Array(maxCount), vy = new Float32Array(maxCount), vz = new Float32Array(maxCount);
    const life = new Float32Array(maxCount), maxLife = new Float32Array(maxCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < maxCount; i++) {
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;

    let cursor = 0;
    let activeCount = 0;

    return {
      emit(x, y, z, ivx, ivy, ivz, ml) {
        const i = cursor;
        cursor = (cursor + 1) % maxCount;
        px[i] = x; py[i] = y; pz[i] = z;
        vx[i] = ivx; vy[i] = ivy; vz[i] = ivz;
        life[i] = ml; maxLife[i] = ml;
      },
      update(dt, gravity, drag) {
        let dirty = false;
        let active = 0;
        for (let i = 0; i < maxCount; i++) {
          if (life[i] > 0) {
            dirty = true;
            life[i] -= dt;
            vx[i] *= drag;
            vy[i] = vy[i] * drag + gravity * dt;
            vz[i] *= drag;
            px[i] += vx[i] * dt;
            py[i] += vy[i] * dt;
            pz[i] += vz[i] * dt;

            const groundY = sampleH(px[i], pz[i]) + 0.06;
            if (py[i] < groundY) {
              py[i] = groundY;
              vy[i] = Math.abs(vy[i]) * bounce;
              vx[i] *= 0.6;
              vz[i] *= 0.6;
            }

            if (life[i] > 0) {
              active++;
              const r = Math.max(0, life[i] / (maxLife[i] || 1));
              const s = grow ? (0.45 + (1 - r) * 1.45) * r : r;
              dummy.position.set(px[i], py[i], pz[i]);
              dummy.rotation.set(life[i] * 6, life[i] * 8, life[i] * 4);
              dummy.scale.setScalar(s);
            } else {
              dummy.scale.setScalar(0);
            }
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
          }
        }
        activeCount = active;
        if (dirty) mesh.instanceMatrix.needsUpdate = true;
      },
      getActiveCount: () => activeCount,
    };
  }

  const chaffPool = createPool(300, new THREE.BoxGeometry(0.2, 0.05, 0.12), 0xe8cc7a, 0.88, 0.35, false);
  const smokePool = createPool(96, new THREE.DodecahedronGeometry(0.24, 0), 0x62676d, 0.42, 0.0, true);
  const grainPool = createPool(240, new THREE.SphereGeometry(0.085, 6, 5), 0xfacc15, 1.0, 0.25, false);

  function updateParticles(dt) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    chaffPool.update(safeDt, -3.2, 0.96);
    smokePool.update(safeDt, 0.9, 0.97);
    grainPool.update(safeDt, -9.8, 0.99);
  }

  function getStats() {
    return {
      activeParticles: chaffPool.getActiveCount() + smokePool.getActiveCount() + grainPool.getActiveCount(),
      pitchDeg: Number((susp.pitch * 57.2958).toFixed(1)),
      rollDeg: Number((susp.roll * 57.2958).toFixed(1)),
    };
  }

  return {
    computeSuspension,
    emitChaff: chaffPool.emit,
    emitSmoke: smokePool.emit,
    emitGrain: grainPool.emit,
    updateParticles,
    getStats,
  };
}
