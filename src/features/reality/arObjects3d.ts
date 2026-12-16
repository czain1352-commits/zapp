import * as THREE from 'three';
import {
  AR_OBJECTS_META,
  ArObjectId,
  ArObjectState,
  ArPlacementLayer,
  ArSettings,
  clampArSettings,
  evaluateArObjectBudget,
  ResolvedQualityTier,
} from './realityTypes';

/** Pre-allocated scratch helpers (zero per-frame heap allocations) */
const _dummy = new THREE.Object3D();

export interface BuiltArObject {
  id: ArObjectId;
  group: THREE.Group;
  update: (elapsedSec: number, intensityFactor: number, qualityFactor: number) => void;
  dispose: () => void;
}

function seeded(seed: number): number {
  const v = Math.sin(seed * 19.37 + 41.13) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * 1. Virtual Plant: Multi-part ceramic planter, rim collar, soil bed & arched Monstera/fern leaves.
 */
function buildVirtualPlant(): BuiltArObject {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // Lathe ceramic pot profile (bottom-center pivot at y=0)
  const potProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.32, 0),
    new THREE.Vector2(0.42, 0.58),
    new THREE.Vector2(0.45, 0.68),
    new THREE.Vector2(0.38, 0.68),
    new THREE.Vector2(0.35, 0.56),
    new THREE.Vector2(0, 0.56),
  ];
  const potGeo = new THREE.LatheGeometry(potProfile, 20);
  const potMat = new THREE.MeshStandardMaterial({
    color: 0xd6cfc2,
    roughness: 0.72,
    metalness: 0.05,
  });
  geometries.push(potGeo);
  materials.push(potMat);
  const potMesh = new THREE.Mesh(potGeo, potMat);
  potMesh.castShadow = true;
  potMesh.receiveShadow = true;
  group.add(potMesh);

  // Brushed brass accent band around planter
  const bandGeo = new THREE.CylinderGeometry(0.428, 0.415, 0.07, 20, 1, true);
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0xd9a74a,
    roughness: 0.28,
    metalness: 0.85,
  });
  geometries.push(bandGeo);
  materials.push(bandMat);
  const bandMesh = new THREE.Mesh(bandGeo, bandMat);
  bandMesh.position.y = 0.53;
  group.add(bandMesh);

  // Dark soil disc
  const soilGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.05, 16);
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.95, metalness: 0 });
  geometries.push(soilGeo);
  materials.push(soilMat);
  const soilMesh = new THREE.Mesh(soilGeo, soilMat);
  soilMesh.position.y = 0.57;
  group.add(soilMesh);

  // Shaped botanical leaves + curved stems
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.28, 0.14, 0.34, 0.52, 0, 0.86);
  leafShape.bezierCurveTo(-0.34, 0.52, -0.28, 0.14, 0, 0);
  const leafGeo = new THREE.ExtrudeGeometry(leafShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 8,
  });
  const stemGeo = new THREE.CylinderGeometry(0.016, 0.024, 0.65, 6);
  stemGeo.translate(0, 0.32, 0);
  geometries.push(leafGeo, stemGeo);

  const leafMatA = new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.42, metalness: 0.05 });
  const leafMatB = new THREE.MeshStandardMaterial({ color: 0x38a169, roughness: 0.36, metalness: 0.06 });
  materials.push(leafMatA, leafMatB);

  const fronds: Array<{ pivot: THREE.Group; baseRotX: number; baseRotZ: number; phase: number }> = [];
  const leafCount = 9;
  for (let i = 0; i < leafCount; i += 1) {
    const angle = (i / leafCount) * Math.PI * 2 + seeded(i) * 0.3;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(angle) * 0.08, 0.56, Math.sin(angle) * 0.08);
    pivot.rotation.y = angle;

    const stem = new THREE.Mesh(stemGeo, leafMatA);
    const heightScale = 0.85 + seeded(i * 3) * 0.45;
    stem.scale.set(1, heightScale, 1);
    pivot.add(stem);

    const blade = new THREE.Mesh(leafGeo, i % 2 === 0 ? leafMatA : leafMatB);
    blade.position.set(0, 0.62 * heightScale, 0);
    blade.rotation.x = 0.72 + seeded(i * 5) * 0.35;
    blade.scale.setScalar(0.62 + seeded(i * 7) * 0.34);
    blade.castShadow = true;
    pivot.add(blade);

    const baseRotX = 0.22 + (i % 3) * 0.14;
    const baseRotZ = (seeded(i * 9) - 0.5) * 0.15;
    pivot.rotation.x = baseRotX;
    pivot.rotation.z = baseRotZ;
    group.add(pivot);
    fronds.push({ pivot, baseRotX, baseRotZ, phase: i * 0.8 });
  }

  return {
    id: 'ar_virtual_plants',
    group,
    update: (elapsedSec, intensityFactor) => {
      const swayAmp = 0.045 * intensityFactor;
      for (const f of fronds) {
        f.pivot.rotation.x = f.baseRotX + Math.sin(elapsedSec * 1.45 + f.phase) * swayAmp;
        f.pivot.rotation.z = f.baseRotZ + Math.cos(elapsedSec * 1.15 + f.phase) * swayAmp * 0.7;
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

/**
 * 2. Flying Birds: Multi-part birds (body, beak, tail, hinged wings) circling overhead.
 */
function buildFlyingBirds(): BuiltArObject {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const bodyGeo = new THREE.ConeGeometry(0.055, 0.26, 7);
  bodyGeo.rotateX(Math.PI / 2);
  const wingGeo = new THREE.BoxGeometry(0.24, 0.012, 0.09);
  wingGeo.translate(0.12, 0, 0);
  const beakGeo = new THREE.ConeGeometry(0.018, 0.06, 5);
  beakGeo.rotateX(Math.PI / 2);
  geometries.push(bodyGeo, wingGeo, beakGeo);

  const birdMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.12 });
  const chestMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65, metalness: 0.04 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.1 });
  materials.push(birdMat, chestMat, beakMat);

  const birds: Array<{
    root: THREE.Group;
    leftWing: THREE.Mesh;
    rightWing: THREE.Mesh;
    radiusX: number;
    radiusZ: number;
    yOffset: number;
    speed: number;
    phase: number;
  }> = [];

  const maxBirds = 6;
  for (let i = 0; i < maxBirds; i += 1) {
    const root = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, i % 2 === 0 ? birdMat : chestMat);
    const beak = new THREE.Mesh(beakGeo, beakMat);
    beak.position.z = 0.15;
    const leftWing = new THREE.Mesh(wingGeo, birdMat);
    const rightWing = new THREE.Mesh(wingGeo, birdMat);
    rightWing.scale.x = -1;
    root.add(body, beak, leftWing, rightWing);
    root.scale.setScalar(0.85 + seeded(i * 11) * 0.4);
    group.add(root);

    birds.push({
      root,
      leftWing,
      rightWing,
      radiusX: 0.9 + (i % 3) * 0.45,
      radiusZ: 0.55 + (i % 2) * 0.35,
      yOffset: (seeded(i * 5) - 0.5) * 0.55,
      speed: 0.65 + seeded(i * 7) * 0.35,
      phase: i * 1.15,
    });
  }

  return {
    id: 'ar_flying_birds',
    group,
    update: (elapsedSec, intensityFactor, qualityFactor) => {
      const activeBirds = Math.max(2, Math.round(maxBirds * Math.min(1, intensityFactor * 0.85) * qualityFactor));
      for (let i = 0; i < birds.length; i += 1) {
        const b = birds[i];
        b.root.visible = i < activeBirds;
        if (!b.root.visible) continue;
        const t = elapsedSec * b.speed + b.phase;
        const nx = Math.cos(t) * b.radiusX;
        const nz = Math.sin(t) * b.radiusZ;
        const ny = b.yOffset + Math.sin(t * 1.7) * 0.16;
        b.root.position.set(nx, ny, nz);
        b.root.rotation.y = -t;
        const flap = Math.sin(elapsedSec * (8.5 + i * 0.6)) * (0.48 + 0.18 * intensityFactor);
        b.leftWing.rotation.z = flap;
        b.rightWing.rotation.z = -flap;
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

/**
 * 3. Morpho Butterflies: Iridescent translucent double wings fluttering gently.
 */
function buildButterflies(): BuiltArObject {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const bodyGeo = new THREE.CapsuleGeometry(0.012, 0.09, 4, 6);
  bodyGeo.rotateX(Math.PI / 2);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.bezierCurveTo(0.08, 0.08, 0.16, 0.06, 0.14, -0.02);
  wingShape.bezierCurveTo(0.11, -0.09, 0.04, -0.08, 0, -0.03);
  const wingGeo = new THREE.ShapeGeometry(wingShape, 6);
  geometries.push(bodyGeo, wingGeo);

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7, metalness: 0.1 });
  const tealWingMat = new THREE.MeshPhysicalMaterial({
    color: 0x2dd4bf,
    emissive: 0x0d9488,
    emissiveIntensity: 0.25,
    roughness: 0.24,
    metalness: 0.35,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  const amberWingMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.22,
    roughness: 0.28,
    metalness: 0.25,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  materials.push(bodyMat, tealWingMat, amberWingMat);

  const items: Array<{
    root: THREE.Group;
    leftWing: THREE.Mesh;
    rightWing: THREE.Mesh;
    phase: number;
    spanX: number;
    spanY: number;
    speed: number;
  }> = [];

  const maxCount = 6;
  for (let i = 0; i < maxCount; i += 1) {
    const root = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    const mat = i % 2 === 0 ? tealWingMat : amberWingMat;
    const leftWing = new THREE.Mesh(wingGeo, mat);
    const rightWing = new THREE.Mesh(wingGeo, mat);
    leftWing.rotation.x = -Math.PI / 2;
    rightWing.rotation.x = -Math.PI / 2;
    rightWing.scale.x = -1;
    root.add(body, leftWing, rightWing);
    root.scale.setScalar(0.95 + seeded(i * 3) * 0.45);
    group.add(root);

    items.push({
      root,
      leftWing,
      rightWing,
      phase: i * 1.4,
      spanX: 0.55 + seeded(i * 17) * 0.8,
      spanY: 0.25 + seeded(i * 23) * 0.35,
      speed: 0.72 + seeded(i * 13) * 0.4,
    });
  }

  return {
    id: 'ar_butterflies',
    group,
    update: (elapsedSec, intensityFactor, qualityFactor) => {
      const active = Math.max(2, Math.round(maxCount * Math.min(1, intensityFactor * 0.9) * qualityFactor));
      for (let i = 0; i < items.length; i += 1) {
        const b = items[i];
        b.root.visible = i < active;
        if (!b.root.visible) continue;
        const t = elapsedSec * b.speed + b.phase;
        b.root.position.set(
          Math.sin(t) * b.spanX,
          Math.sin(t * 2.1) * b.spanY,
          Math.cos(t * 0.8) * 0.38,
        );
        b.root.rotation.y = Math.cos(t) * 0.8;
        b.root.rotation.z = Math.sin(t * 1.4) * 0.22;
        const flap = Math.sin(elapsedSec * 12 + b.phase) * 0.85;
        b.leftWing.rotation.y = flap;
        b.rightWing.rotation.y = -flap;
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

/**
 * 4. Decorative Lights: Catenary cord, brass bulb sockets & glowing warm amber globes.
 */
function buildDecorativeLights(): BuiltArObject {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const curvePts: THREE.Vector3[] = [];
  const bulbCount = 9;
  for (let i = 0; i <= 16; i += 1) {
    const u = i / 16 - 0.5;
    const x = u * 4.4;
    const sag = -(1 - u * u * 4) * 0.48;
    curvePts.push(new THREE.Vector3(x, sag, 0));
  }
  const cordCurve = new THREE.CatmullRomCurve3(curvePts);
  const cordGeo = new THREE.TubeGeometry(cordCurve, 24, 0.016, 6, false);
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.2 });
  const socketGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.075, 8);
  const socketMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.3, metalness: 0.85 });
  const bulbGeo = new THREE.SphereGeometry(0.082, 12, 10);
  const haloGeo = new THREE.SphereGeometry(0.145, 10, 8);
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  geometries.push(cordGeo, socketGeo, bulbGeo, haloGeo);
  materials.push(cordMat, socketMat, haloMat);

  group.add(new THREE.Mesh(cordGeo, cordMat));

  const bulbMats: THREE.MeshStandardMaterial[] = [];
  const bulbs: THREE.Group[] = [];
  for (let i = 0; i < bulbCount; i += 1) {
    const u = (i + 0.5) / bulbCount;
    const pt = cordCurve.getPoint(u);
    const holder = new THREE.Group();
    holder.position.copy(pt);

    const sock = new THREE.Mesh(socketGeo, socketMat);
    sock.position.y = -0.04;
    const bMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.15,
      metalness: 0.05,
    });
    materials.push(bMat);
    bulbMats.push(bMat);
    const globe = new THREE.Mesh(bulbGeo, bMat);
    globe.position.y = -0.14;
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.y = -0.14;
    holder.add(sock, globe, halo);
    group.add(holder);
    bulbs.push(holder);
  }

  return {
    id: 'ar_decorative_lights',
    group,
    update: (elapsedSec, intensityFactor) => {
      group.rotation.x = Math.sin(elapsedSec * 0.9) * 0.035;
      for (let i = 0; i < bulbMats.length; i += 1) {
        const pulse = 0.85 + Math.sin(elapsedSec * 2.2 + i * 0.7) * 0.22;
        bulbMats[i].emissiveIntensity = 1.25 * intensityFactor * pulse;
        bulbs[i].rotation.z = Math.sin(elapsedSec * 1.4 + i) * 0.04;
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

/**
 * 5. Floating Particles: Single-draw-call InstancedMesh warm golden fireflies & sun motes.
 */
function buildFloatingParticles(): BuiltArObject {
  const group = new THREE.Group();
  const count = 42;
  const geo = new THREE.SphereGeometry(0.035, 7, 6);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.frustumCulled = false;
  group.add(inst);

  const seeds = Array.from({ length: count }, (_, i) => ({
    x: (seeded(i * 3 + 1) - 0.5) * 4.8,
    y: (seeded(i * 3 + 2) - 0.5) * 2.5,
    z: (seeded(i * 3 + 3) - 0.5) * 2.0,
    speed: 0.38 + seeded(i * 7) * 0.45,
    phase: seeded(i * 11) * Math.PI * 2,
    size: 0.55 + seeded(i * 13) * 0.85,
  }));

  return {
    id: 'ar_floating_particles',
    group,
    update: (elapsedSec, intensityFactor, qualityFactor) => {
      const visibleCount = Math.max(10, Math.round(count * Math.min(1, intensityFactor) * qualityFactor));
      inst.count = visibleCount;
      mat.opacity = Math.min(0.95, 0.55 + intensityFactor * 0.32);

      for (let i = 0; i < visibleCount; i += 1) {
        const s = seeds[i];
        const t = elapsedSec * s.speed + s.phase;
        _dummy.position.set(
          s.x + Math.sin(t * 0.8) * 0.25,
          s.y + Math.cos(t) * 0.22,
          s.z + Math.sin(t * 0.6) * 0.2,
        );
        const twinkle = s.size * (0.65 + 0.45 * Math.sin(t * 2.4));
        _dummy.scale.setScalar(twinkle);
        _dummy.updateMatrix();
        inst.setMatrixAt(i, _dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * 6. Environmental Object: Glass & brushed brass lantern terrarium with glowing botanical sprig.
 */
function buildEnvLantern(): BuiltArObject {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4a346,
    roughness: 0.24,
    metalness: 0.9,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.12,
    metalness: 0.05,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.78, metalness: 0 });
  materials.push(brassMat, glassMat, flameMat, mossMat);

  const baseGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.08, 8);
  const topCapGeo = new THREE.ConeGeometry(0.32, 0.24, 8);
  const ringGeo = new THREE.TorusGeometry(0.08, 0.016, 8, 16);
  const pillarGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.56, 6);
  const glassGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.52, 8);
  const coreGeo = new THREE.SphereGeometry(0.075, 10, 8);
  const mossGeo = new THREE.DodecahedronGeometry(0.14, 0);
  geometries.push(baseGeo, topCapGeo, ringGeo, pillarGeo, glassGeo, coreGeo, mossGeo);

  const base = new THREE.Mesh(baseGeo, brassMat);
  base.position.y = 0.04;
  group.add(base);

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const p = new THREE.Mesh(pillarGeo, brassMat);
    p.position.set(Math.cos(a) * 0.27, 0.36, Math.sin(a) * 0.27);
    group.add(p);
  }

  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.position.y = 0.34;
  group.add(glass);

  const moss = new THREE.Mesh(mossGeo, mossMat);
  moss.position.set(-0.07, 0.14, 0.04);
  moss.scale.set(1.2, 0.55, 1.1);
  group.add(moss);

  const core = new THREE.Mesh(coreGeo, flameMat);
  core.position.set(0.04, 0.24, -0.02);
  group.add(core);

  const cap = new THREE.Mesh(topCapGeo, brassMat);
  cap.position.y = 0.74;
  const ring = new THREE.Mesh(ringGeo, brassMat);
  ring.position.y = 0.9;
  group.add(cap, ring);

  return {
    id: 'ar_env_lantern',
    group,
    update: (elapsedSec, intensityFactor) => {
      flameMat.emissiveIntensity = (1.25 + Math.sin(elapsedSec * 5.2) * 0.25) * intensityFactor;
      core.scale.setScalar(0.92 + Math.sin(elapsedSec * 4.1) * 0.08);
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

/**
 * 7. Water & Nature Effects: Falling blossom petals + glistening water mist droplets.
 */
function buildWaterAndPetals(): BuiltArObject {
  const group = new THREE.Group();
  const petalCount = 26;
  const dropCount = 22;

  const petalGeo = new THREE.CircleGeometry(0.06, 5);
  petalGeo.scale(1, 0.62, 1);
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xf9a8d4,
    roughness: 0.45,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const petalInst = new THREE.InstancedMesh(petalGeo, petalMat, petalCount);
  petalInst.frustumCulled = false;

  const dropGeo = new THREE.SphereGeometry(0.026, 7, 6);
  const dropMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.7,
  });
  const dropInst = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
  dropInst.frustumCulled = false;

  group.add(petalInst, dropInst);

  const pSeeds = Array.from({ length: petalCount }, (_, i) => ({
    x: (seeded(i * 5 + 1) - 0.5) * 4.4,
    yOff: seeded(i * 5 + 2) * 3,
    z: (seeded(i * 5 + 3) - 0.5) * 1.4,
    speed: 0.35 + seeded(i * 9) * 0.3,
    phase: seeded(i * 11) * Math.PI * 2,
  }));

  const dSeeds = Array.from({ length: dropCount }, (_, i) => ({
    x: (seeded(i * 7 + 2) - 0.5) * 4.2,
    yOff: seeded(i * 7 + 4) * 3,
    z: (seeded(i * 7 + 6) - 0.5) * 1.5,
    speed: 0.65 + seeded(i * 13) * 0.45,
  }));

  return {
    id: 'ar_water_petals',
    group,
    update: (elapsedSec, intensityFactor, qualityFactor) => {
      const pCount = Math.max(8, Math.round(petalCount * Math.min(1, intensityFactor) * qualityFactor));
      const dCount = Math.max(8, Math.round(dropCount * Math.min(1, intensityFactor) * qualityFactor));
      petalInst.count = pCount;
      dropInst.count = dCount;

      for (let i = 0; i < pCount; i += 1) {
        const s = pSeeds[i];
        const cycle = (s.yOff - elapsedSec * s.speed) % 3;
        const y = cycle < -1.5 ? cycle + 3 : cycle;
        _dummy.position.set(
          s.x + Math.sin(elapsedSec * 1.2 + s.phase) * 0.35,
          y,
          s.z,
        );
        _dummy.rotation.set(elapsedSec * 1.4 + s.phase, elapsedSec + s.phase, Math.sin(elapsedSec) * 0.6);
        _dummy.scale.setScalar(0.9);
        _dummy.updateMatrix();
        petalInst.setMatrixAt(i, _dummy.matrix);
      }
      petalInst.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < dCount; i += 1) {
        const s = dSeeds[i];
        const cycle = (s.yOff - elapsedSec * s.speed) % 3;
        const y = cycle < -1.5 ? cycle + 3 : cycle;
        _dummy.position.set(s.x, y, s.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(0.85);
        _dummy.updateMatrix();
        dropInst.setMatrixAt(i, _dummy.matrix);
      }
      dropInst.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      petalGeo.dispose();
      petalMat.dispose();
      dropGeo.dispose();
      dropMat.dispose();
    },
  };
}

/**
 * 8. Compatible 3D Decoration: Brushed gold & sapphire orbital halo sculpture.
 */
function build3dRing(): BuiltArObject {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const outerGeo = new THREE.TorusGeometry(0.75, 0.035, 12, 42);
  const innerGeo = new THREE.TorusGeometry(0.56, 0.022, 10, 36);
  const gemGeo = new THREE.OctahedronGeometry(0.09, 0);
  geometries.push(outerGeo, innerGeo, gemGeo);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.2,
    metalness: 0.92,
  });
  const indigoMat = new THREE.MeshStandardMaterial({
    color: 0x818cf8,
    emissive: 0x4f46e5,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.72,
  });
  materials.push(goldMat, indigoMat);

  const outerRing = new THREE.Mesh(outerGeo, goldMat);
  const innerRing = new THREE.Mesh(innerGeo, indigoMat);
  group.add(outerRing, innerRing);

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    const gem = new THREE.Mesh(gemGeo, indigoMat);
    gem.position.set(Math.cos(a) * 0.75, Math.sin(a) * 0.75, 0);
    outerRing.add(gem);
  }

  return {
    id: 'ar_3d_ring',
    group,
    update: (elapsedSec, intensityFactor) => {
      outerRing.rotation.y = Math.sin(elapsedSec * 0.45) * 0.25;
      innerRing.rotation.x = Math.cos(elapsedSec * 0.65) * 0.35;
      innerRing.rotation.z = elapsedSec * 0.4;
      indigoMat.emissiveIntensity = 0.38 * intensityFactor;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

function buildArObjectById(id: ArObjectId): BuiltArObject {
  switch (id) {
    case 'ar_virtual_plants':
      return buildVirtualPlant();
    case 'ar_flying_birds':
      return buildFlyingBirds();
    case 'ar_butterflies':
      return buildButterflies();
    case 'ar_decorative_lights':
      return buildDecorativeLights();
    case 'ar_floating_particles':
      return buildFloatingParticles();
    case 'ar_env_lantern':
      return buildEnvLantern();
    case 'ar_water_petals':
      return buildWaterAndPetals();
    case 'ar_3d_ring':
    default:
      return build3dRing();
  }
}

/**
 * Manages a collection of interactive AR objects inside a parent Three.js Scene.
 * Allocates objects lazily only when enabled and enforces device performance budgets.
 */
export class Ar3dSceneController {
  readonly root = new THREE.Group();
  private built = new Map<ArObjectId, BuiltArObject>();

  attachToScene(scene: THREE.Scene): void {
    if (this.root.parent !== scene) {
      scene.add(this.root);
    }
  }

  detachFromScene(): void {
    this.root.parent?.remove(this.root);
  }

  setVisibleLayerFilter(layer: ArPlacementLayer | 'all'): void {
    for (const [id, obj] of this.built.entries()) {
      const assigned = (obj.group.userData.layer as ArPlacementLayer | undefined) || 'front';
      obj.group.visible =
        Boolean(obj.group.userData.activeVisible) && (layer === 'all' || assigned === layer);
      void id;
    }
  }

  update(params: {
    elapsedSec: number;
    arSettings: ArSettings;
    quality: ResolvedQualityTier;
    thermalThrottled: boolean;
    isWorld3d: boolean;
  }): number {
    const ar = clampArSettings(params.arSettings);
    const budget = evaluateArObjectBudget(params.quality, params.thermalThrottled);
    const qualityFactor =
      params.quality === 'low' || params.thermalThrottled
        ? 0.55
        : params.quality === 'medium'
          ? 0.8
          : 1;
    const intensityFactor = ar.intensity / 100;

    let renderedCount = 0;

    for (const meta of AR_OBJECTS_META) {
      const st: ArObjectState = ar.objects[meta.id];
      const shouldShow = st.enabled && renderedCount < budget;

      let obj = this.built.get(meta.id);
      if (!shouldShow) {
        if (obj) {
          obj.group.visible = false;
          obj.group.userData.activeVisible = false;
        }
        continue;
      }

      if (!obj) {
        obj = buildArObjectById(meta.id);
        this.built.set(meta.id, obj);
        this.root.add(obj.group);
      }

      renderedCount += 1;
      obj.group.visible = true;
      obj.group.userData.activeVisible = true;
      obj.group.userData.layer = st.layer;

      // Map user stage coordinates (-100..100 X, -60..60 Y) into coherent 3D world/overlay space
      if (params.isWorld3d) {
        const px = (st.x / 100) * 6.2;
        const isGrounded = meta.id === 'ar_virtual_plants' || meta.id === 'ar_env_lantern';
        const py = isGrounded
          ? Math.max(0.02, 0.25 + ((st.y + 60) / 120) * 1.6)
          : 2.1 + (st.y / 60) * 1.9;
        const pz = st.layer === 'behind' ? -15.4 : -9.6;
        obj.group.position.set(px, py, pz);
      } else {
        const px = (st.x / 100) * 3.85;
        const py = 1.4 + (st.y / 60) * 1.75;
        const pz = st.layer === 'behind' ? -6.4 : -4.2;
        obj.group.position.set(px, py, pz);
      }

      const worldScaleBoost = params.isWorld3d ? 1.38 : 1.0;
      obj.group.scale.setScalar((st.scale / 100) * worldScaleBoost);
      obj.group.rotation.y = THREE.MathUtils.degToRad(st.rotationDeg);
      obj.update(params.elapsedSec, intensityFactor, qualityFactor);
    }

    return renderedCount;
  }

  dispose(): void {
    for (const obj of this.built.values()) {
      this.root.remove(obj.group);
      obj.dispose();
    }
    this.built.clear();
    this.detachFromScene();
  }
}
