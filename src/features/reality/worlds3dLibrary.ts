import * as THREE from 'three';
import { ResolvedQualityTier, QUALITY_PROFILES } from './realityTypes';
import { WorldAssetBundle } from '../../services/realityWorldCache';
import { getWorld3dById } from './worlds3dMeta';

export interface BuiltWorld3dScene {
  scene: THREE.Scene;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  update: (elapsedSec: number) => void;
  dispose: () => void;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Pre-allocated scratch helpers reused in render loops (zero per-frame allocations) */
const _dummyObj = new THREE.Object3D();
const _tmpVec = new THREE.Vector3();

function createCanvasTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function addDriftingClouds(
  parent: THREE.Group,
  count: number,
  colorHex: number,
  opacity: number,
  heightMin: number,
  heightMax: number,
  radius: number,
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[],
): Array<{ group: THREE.Group; baseAngle: number; radius: number; speed: number; y: number }> {
  const puffGeo = new THREE.SphereGeometry(1, 10, 8);
  geometries.push(puffGeo);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.95,
    metalness: 0,
    transparent: opacity < 0.99,
    opacity,
  });
  materials.push(cloudMat);

  const items: Array<{ group: THREE.Group; baseAngle: number; radius: number; speed: number; y: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const cg = new THREE.Group();
    const puffs = 3 + (i % 3);
    for (let p = 0; p < puffs; p += 1) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      m.position.set((p - 1) * 1.6, seededRand(i * 11 + p) * 0.45, (seededRand(i * 7 + p) - 0.5) * 0.9);
      m.scale.set(1.9 + seededRand(p + i) * 0.9, 0.72 + seededRand(p * 3) * 0.35, 1.25);
      cg.add(m);
    }
    const baseAngle = (i / count) * Math.PI * 2;
    const dist = radius * (0.72 + seededRand(i * 19) * 0.4);
    const y = heightMin + seededRand(i * 13) * (heightMax - heightMin);
    cg.position.set(Math.sin(baseAngle) * dist, y, -Math.cos(baseAngle) * dist);
    cg.lookAt(0, y, 0);
    parent.add(cg);
    items.push({
      group: cg,
      baseAngle,
      radius: dist,
      speed: 0.012 + seededRand(i * 23) * 0.015,
      y,
    });
  }
  return items;
}

function buildPalmTree(
  height: number,
  barkMat: THREE.Material,
  frondMat: THREE.Material,
  geometries: THREE.BufferGeometry[],
): { root: THREE.Group; crown: THREE.Group } {
  const root = new THREE.Group();
  const segments = 5;
  const segH = height / segments;
  let curX = 0;
  let curY = 0;

  for (let s = 0; s < segments; s += 1) {
    const rBot = 0.24 * (1 - s * 0.14);
    const rTop = 0.24 * (1 - (s + 1) * 0.14);
    const cyl = new THREE.CylinderGeometry(rTop, rBot, segH + 0.08, 7);
    geometries.push(cyl);
    const part = new THREE.Mesh(cyl, barkMat);
    const lean = s * 0.14;
    curX += lean * 0.32;
    curY += segH;
    part.position.set(curX, curY - segH * 0.5, 0);
    part.rotation.z = -lean * 0.4;
    part.castShadow = true;
    root.add(part);
  }

  const crown = new THREE.Group();
  crown.position.set(curX, curY, 0);
  const frondGeo = new THREE.ConeGeometry(0.42, 2.5, 5);
  frondGeo.scale(1, 1, 0.2);
  frondGeo.translate(0, 1.15, 0);
  geometries.push(frondGeo);

  for (let f = 0; f < 7; f += 1) {
    const frond = new THREE.Mesh(frondGeo, frondMat);
    const angle = (f / 7) * Math.PI * 2;
    frond.rotation.y = angle;
    frond.rotation.x = 1.05 + (f % 2) * 0.22;
    frond.castShadow = true;
    crown.add(frond);
  }
  root.add(crown);
  return { root, crown };
}

function buildPineTree(
  scale: number,
  barkMat: THREE.Material,
  leafMat: THREE.Material,
  geometries: THREE.BufferGeometry[],
): { root: THREE.Group; topCrown: THREE.Group } {
  const root = new THREE.Group();
  const trunkGeo = new THREE.CylinderGeometry(0.14 * scale, 0.25 * scale, 2.2 * scale, 6);
  const tier1Geo = new THREE.ConeGeometry(1.4 * scale, 2.3 * scale, 7);
  const tier2Geo = new THREE.ConeGeometry(1.05 * scale, 2.0 * scale, 7);
  const tier3Geo = new THREE.ConeGeometry(0.7 * scale, 1.6 * scale, 7);
  geometries.push(trunkGeo, tier1Geo, tier2Geo, tier3Geo);

  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.position.y = 1.1 * scale;
  trunk.castShadow = true;
  root.add(trunk);

  const topCrown = new THREE.Group();
  const m1 = new THREE.Mesh(tier1Geo, leafMat);
  m1.position.y = 2.4 * scale;
  m1.castShadow = true;
  const m2 = new THREE.Mesh(tier2Geo, leafMat);
  m2.position.y = 3.5 * scale;
  m2.castShadow = true;
  const m3 = new THREE.Mesh(tier3Geo, leafMat);
  m3.position.y = 4.4 * scale;
  m3.castShadow = true;
  topCrown.add(m1, m2, m3);
  root.add(topCrown);

  return { root, topCrown };
}

function createTerrainHeightMesh(
  width: number,
  depth: number,
  segs: number,
  heightFn: (x: number, z: number) => number,
  material: THREE.Material,
  geometries: THREE.BufferGeometry[],
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, depth, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, heightFn(x, z));
  }
  geo.computeVertexNormals();
  geometries.push(geo);
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

export function buildWorld3dScene(
  worldId: string,
  quality: ResolvedQualityTier,
  bundle: WorldAssetBundle,
): BuiltWorld3dScene {
  const preset = getWorld3dById(worldId);
  const profile = QUALITY_PROFILES[quality];
  const isLow = quality === 'low';
  const segScale = isLow ? 0.6 : quality === 'medium' ? 0.85 : 1;

  const scene = new THREE.Scene();
  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const skyTex = createCanvasTexture(bundle.skyCanvas, 1, 1);
  const groundTex = createCanvasTexture(bundle.groundCanvas, 6, 6);
  const detailTex = createCanvasTexture(bundle.detailCanvas, 2, 2);
  textures.push(skyTex, groundTex, detailTex);

  // Seamless 360 sky dome so camera orbit looks natural in every direction
  const skyGeo = new THREE.SphereGeometry(95, 24, 14);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    fog: false,
  });
  geometries.push(skyGeo);
  materials.push(skyMat);
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Shared lights (customized per environment)
  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.72);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 1.8);
  sunLight.position.set(14, 20, 12);
  sunLight.castShadow = profile.enableShadows;
  if (profile.enableShadows) {
    sunLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 65;
    sunLight.shadow.camera.left = -18;
    sunLight.shadow.camera.right = 18;
    sunLight.shadow.camera.top = 18;
    sunLight.shadow.camera.bottom = -18;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.02;
  }
  scene.add(sunLight);

  const updaters: Array<(t: number) => void> = [];

  switch (preset.id) {
    case 'world3d_tropical_forest': {
      scene.fog = new THREE.FogExp2(0x134e3a, 0.022);
      hemiLight.color.setHex(0xbef264);
      hemiLight.groundColor.setHex(0x064e3b);
      sunLight.color.setHex(0xfef08a);
      sunLight.intensity = 2.0;

      const groundMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.92 });
      const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.88 });
      const frondMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65, side: THREE.DoubleSide });
      const fernMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.7, side: THREE.DoubleSide });
      materials.push(groundMat, barkMat, frondMat, fernMat);

      const terrain = createTerrainHeightMesh(
        64,
        64,
        Math.round(28 * segScale),
        (x, z) => Math.sin(x * 0.14) * Math.cos(z * 0.14) * 1.4 - 1.2 + Math.max(0, (Math.hypot(x, z) - 10) * 0.16),
        groundMat,
        geometries,
      );
      rootGroup.add(terrain);

      const palmCrowns: Array<{ crown: THREE.Group; phase: number }> = [];
      const treeCount = Math.round(14 * segScale);
      for (let i = 0; i < treeCount; i += 1) {
        const angle = (i / treeCount) * Math.PI * 2 + seededRand(i) * 0.3;
        const dist = 6.5 + seededRand(i * 5) * 11;
        const px = Math.sin(angle) * dist;
        const pz = -Math.cos(angle) * dist - 3;
        const { root, crown } = buildPalmTree(5.2 + seededRand(i * 9) * 3.5, barkMat, frondMat, geometries);
        root.position.set(px, -0.8, pz);
        root.rotation.y = seededRand(i * 3) * Math.PI * 2;
        rootGroup.add(root);
        palmCrowns.push({ crown, phase: i * 0.85 });
      }

      // Instanced jungle ferns for lush ground depth
      const fernGeo = new THREE.ConeGeometry(0.55, 1.35, 5);
      fernGeo.translate(0, 0.5, 0);
      geometries.push(fernGeo);
      const fernCount = Math.round(64 * segScale);
      const ferns = new THREE.InstancedMesh(fernGeo, fernMat, fernCount);
      for (let i = 0; i < fernCount; i += 1) {
        const ang = seededRand(i * 17) * Math.PI * 2;
        const rad = 3.5 + seededRand(i * 19) * 14;
        _dummyObj.position.set(Math.sin(ang) * rad, -0.85, -Math.cos(ang) * rad - 2);
        _dummyObj.rotation.set((seededRand(i) - 0.5) * 0.4, ang, (seededRand(i * 2) - 0.5) * 0.4);
        _dummyObj.scale.setScalar(0.65 + seededRand(i * 7) * 0.95);
        _dummyObj.updateMatrix();
        ferns.setMatrixAt(i, _dummyObj.matrix);
      }
      ferns.instanceMatrix.needsUpdate = true;
      rootGroup.add(ferns);

      // Sunbeam shafts & drifting pollen particles
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const beamGeo = new THREE.ConeGeometry(3.2, 22, 12, 1, true);
      materials.push(beamMat);
      geometries.push(beamGeo);
      for (let b = 0; b < 3; b += 1) {
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(-4 + b * 4.5, 7, -8 - b * 2);
        beam.rotation.z = -0.35;
        rootGroup.add(beam);
      }

      const clouds = addDriftingClouds(rootGroup, isLow ? 3 : 6, 0xfef9c3, 0.42, 11, 16, 26, geometries, materials);

      // Floating golden pollen motes
      const moteCount = Math.round(90 * segScale);
      const moteGeo = new THREE.BufferGeometry();
      const motePos = new Float32Array(moteCount * 3);
      for (let i = 0; i < moteCount; i += 1) {
        motePos[i * 3] = (seededRand(i * 11) - 0.5) * 20;
        motePos[i * 3 + 1] = seededRand(i * 13) * 7;
        motePos[i * 3 + 2] = -2 - seededRand(i * 17) * 16;
      }
      moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
      const moteMat = new THREE.PointsMaterial({ color: 0xfde047, size: 0.14, transparent: true, opacity: 0.78 });
      geometries.push(moteGeo);
      materials.push(moteMat);
      const motes = new THREE.Points(moteGeo, moteMat);
      rootGroup.add(motes);

      updaters.push((t) => {
        for (let i = 0; i < palmCrowns.length; i += 1) {
          const pc = palmCrowns[i];
          pc.crown.rotation.z = Math.sin(t * 1.4 + pc.phase) * 0.07;
          pc.crown.rotation.x = Math.cos(t * 1.1 + pc.phase) * 0.05;
        }
        for (let i = 0; i < clouds.length; i += 1) {
          const c = clouds[i];
          const a = c.baseAngle + t * c.speed;
          c.group.position.set(Math.sin(a) * c.radius, c.y, -Math.cos(a) * c.radius);
          c.group.lookAt(0, c.y, 0);
        }
        motes.rotation.y = Math.sin(t * 0.25) * 0.12;
        motes.position.y = Math.sin(t * 0.9) * 0.25;
        sunLight.intensity = 1.85 + Math.sin(t * 0.5) * 0.22;
      });
      break;
    }

    case 'world3d_mountain_valley': {
      scene.fog = new THREE.FogExp2(0x5b3b5a, 0.015);
      hemiLight.color.setHex(0xfdba74);
      hemiLight.groundColor.setHex(0x1e293b);
      sunLight.color.setHex(0xffedd5);
      sunLight.position.set(-16, 14, -18);

      const rockMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.9 });
      const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
      const barkMat = new THREE.MeshStandardMaterial({ color: 0x452b1d, roughness: 0.9 });
      const pineMat = new THREE.MeshStandardMaterial({ color: 0x164e32, roughness: 0.8 });
      const riverMat = new THREE.MeshPhysicalMaterial({
        color: 0x0ea5e9,
        roughness: 0.14,
        metalness: 0.1,
        clearcoat: 0.9,
      });
      materials.push(rockMat, snowCapMat, barkMat, pineMat, riverMat);

      // Dramatic valley terrain with center canyon dipping for river
      const valley = createTerrainHeightMesh(
        80,
        80,
        Math.round(36 * segScale),
        (x, z) => {
          const canyon = Math.min(1, Math.abs(x + Math.sin(z * 0.09) * 2.4) / 8.5);
          const ridge = (Math.sin(x * 0.18) * Math.cos(z * 0.15) + 1) * 5.2;
          return -1.4 + canyon * canyon * (4.5 + ridge) + (z < -22 ? (-z - 22) * 0.35 : 0);
        },
        rockMat,
        geometries,
      );
      rootGroup.add(valley);

      // Glacial snow peak cones along skyline horizon
      for (let i = 0; i < 6; i += 1) {
        const peakGeo = new THREE.ConeGeometry(8 + seededRand(i) * 4, 15 + seededRand(i * 3) * 8, 6);
        const capGeo = new THREE.ConeGeometry((8 + seededRand(i) * 4) * 0.42, 6.2, 6);
        geometries.push(peakGeo, capGeo);
        const px = -26 + i * 10.5;
        const pz = -30 - seededRand(i * 5) * 10;
        const peak = new THREE.Mesh(peakGeo, rockMat);
        peak.position.set(px, 5.5, pz);
        peak.castShadow = true;
        const cap = new THREE.Mesh(capGeo, snowCapMat);
        cap.position.set(px, 10.2 + seededRand(i * 3) * 3.8, pz);
        rootGroup.add(peak, cap);
      }

      // Winding alpine river
      const riverGeo = new THREE.PlaneGeometry(7, 74, 8, 24);
      riverGeo.rotateX(-Math.PI / 2);
      const rPos = riverGeo.attributes.position;
      for (let i = 0; i < rPos.count; i += 1) {
        const rz = rPos.getZ(i);
        rPos.setX(i, rPos.getX(i) - Math.sin(rz * 0.09) * 2.4);
      }
      riverGeo.computeVertexNormals();
      geometries.push(riverGeo);
      const river = new THREE.Mesh(riverGeo, riverMat);
      river.position.y = -1.15;
      rootGroup.add(river);

      // Pine clusters along valley slopes
      const pineCrowns: Array<{ crown: THREE.Group; phase: number }> = [];
      const pineCount = Math.round(14 * segScale);
      for (let i = 0; i < pineCount; i += 1) {
        const side = i % 2 === 0 ? -1 : 1;
        const px = side * (5 + seededRand(i * 7) * 11);
        const pz = -4 - seededRand(i * 11) * 22;
        const { root, topCrown } = buildPineTree(0.85 + seededRand(i * 3) * 0.65, barkMat, pineMat, geometries);
        root.position.set(px, 0.2, pz);
        rootGroup.add(root);
        pineCrowns.push({ crown: topCrown, phase: i * 0.7 });
      }

      const clouds = addDriftingClouds(rootGroup, isLow ? 4 : 7, 0xffe4e6, 0.65, 11, 18, 30, geometries, materials);

      updaters.push((t) => {
        for (let i = 0; i < pineCrowns.length; i += 1) {
          pineCrowns[i].crown.rotation.z = Math.sin(t * 1.3 + pineCrowns[i].phase) * 0.04;
        }
        for (let i = 0; i < clouds.length; i += 1) {
          const c = clouds[i];
          const a = c.baseAngle + t * c.speed;
          c.group.position.set(Math.sin(a) * c.radius, c.y, -Math.cos(a) * c.radius);
          c.group.lookAt(0, c.y, 0);
        }
        sunLight.position.x = -16 + Math.sin(t * 0.22) * 4;
        sunLight.intensity = 1.7 + Math.sin(t * 0.4) * 0.25;
      });
      break;
    }

    case 'world3d_snow_mountains': {
      scene.fog = new THREE.FogExp2(0x1e3a5f, 0.018);
      hemiLight.color.setHex(0xe0f2fe);
      hemiLight.groundColor.setHex(0x334155);
      sunLight.color.setHex(0xf0f9ff);
      sunLight.intensity = 1.65;

      const snowGroundMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.78 });
      const graniteMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92 });
      const cabinWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.8 });
      const windowGlowMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
      const barkMat = new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.9 });
      const snowPineMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72 });
      materials.push(snowGroundMat, graniteMat, cabinWoodMat, windowGlowMat, barkMat, snowPineMat);

      const terrain = createTerrainHeightMesh(
        76,
        76,
        Math.round(32 * segScale),
        (x, z) => {
          const d = Math.hypot(x, z);
          return -1.3 + Math.sin(x * 0.16) * Math.cos(z * 0.16) * 0.9 + Math.max(0, (d - 9) * 0.26);
        },
        snowGroundMat,
        geometries,
      );
      rootGroup.add(terrain);

      // Sharp snow-draped alpine massif
      for (let i = 0; i < 7; i += 1) {
        const coneGeo = new THREE.ConeGeometry(7 + seededRand(i * 5) * 4, 17 + seededRand(i * 9) * 8, 5);
        const capGeo = new THREE.ConeGeometry(4.2 + seededRand(i * 5) * 2, 10, 5);
        geometries.push(coneGeo, capGeo);
        const ang = -0.9 + i * 0.3;
        const px = Math.sin(ang) * 32;
        const pz = -Math.cos(ang) * 32;
        const m = new THREE.Mesh(coneGeo, graniteMat);
        m.position.set(px, 6.5, pz);
        const cap = new THREE.Mesh(capGeo, snowGroundMat);
        cap.position.set(px, 11.2, pz);
        rootGroup.add(m, cap);
      }

      // Alpine timber chalet with warm glowing cabin windows
      const chalet = new THREE.Group();
      const bodyGeo = new THREE.BoxGeometry(3.8, 2.2, 3.0);
      const roofGeo = new THREE.ConeGeometry(3.2, 1.8, 4);
      const winGeo = new THREE.PlaneGeometry(0.65, 0.7);
      geometries.push(bodyGeo, roofGeo, winGeo);
      const body = new THREE.Mesh(bodyGeo, cabinWoodMat);
      body.position.y = 1.1;
      body.castShadow = true;
      const roof = new THREE.Mesh(roofGeo, snowGroundMat);
      roof.position.y = 3.0;
      roof.rotation.y = Math.PI / 4;
      const w1 = new THREE.Mesh(winGeo, windowGlowMat);
      w1.position.set(-0.9, 1.15, 1.52);
      const w2 = new THREE.Mesh(winGeo, windowGlowMat);
      w2.position.set(0.9, 1.15, 1.52);
      chalet.add(body, roof, w1, w2);
      chalet.position.set(-7.5, -0.7, -14);
      chalet.rotation.y = 0.45;
      rootGroup.add(chalet);

      // Snow-dusted pines
      for (let i = 0; i < Math.round(12 * segScale); i += 1) {
        const px = (i % 2 === 0 ? 1 : -1) * (4.5 + seededRand(i * 7) * 10);
        const pz = -5 - seededRand(i * 13) * 18;
        const { root } = buildPineTree(0.75 + seededRand(i) * 0.55, barkMat, snowPineMat, geometries);
        root.position.set(px, -0.6, pz);
        rootGroup.add(root);
      }

      // Falling 3D snowfall particle system
      const snowCount = Math.round(280 * segScale);
      const snowGeo = new THREE.BufferGeometry();
      const snowPos = new Float32Array(snowCount * 3);
      for (let i = 0; i < snowCount; i += 1) {
        snowPos[i * 3] = (seededRand(i * 3) - 0.5) * 30;
        snowPos[i * 3 + 1] = seededRand(i * 7) * 16;
        snowPos[i * 3 + 2] = -1 - seededRand(i * 11) * 24;
      }
      snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
      const snowMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, transparent: true, opacity: 0.88 });
      geometries.push(snowGeo);
      materials.push(snowMat);
      const snowPoints = new THREE.Points(snowGeo, snowMat);
      rootGroup.add(snowPoints);

      const clouds = addDriftingClouds(rootGroup, isLow ? 3 : 6, 0xe2e8f0, 0.55, 12, 18, 28, geometries, materials);

      updaters.push((t) => {
        const arr = snowGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < snowCount; i += 1) {
          let y = arr.getY(i) - 0.055;
          if (y < -1) y = 15;
          const x = arr.getX(i) + Math.sin(t * 1.4 + i) * 0.012;
          arr.setXY(i, x, y);
        }
        arr.needsUpdate = true;
        for (let i = 0; i < clouds.length; i += 1) {
          const c = clouds[i];
          const a = c.baseAngle + t * c.speed;
          c.group.position.set(Math.sin(a) * c.radius, c.y, -Math.cos(a) * c.radius);
          c.group.lookAt(0, c.y, 0);
        }
      });
      break;
    }

    case 'world3d_beautiful_beach': {
      scene.fog = new THREE.FogExp2(0x7dd3fc, 0.012);
      hemiLight.color.setHex(0xe0f2fe);
      hemiLight.groundColor.setHex(0xd97706);
      sunLight.color.setHex(0xfffbeb);
      sunLight.intensity = 2.1;

      const sandMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.92 });
      const oceanMat = new THREE.MeshPhysicalMaterial({
        map: detailTex,
        color: 0x06b6d4,
        roughness: 0.15,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.12,
      });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.85 });
      const barkMat = new THREE.MeshStandardMaterial({ color: 0x6d4c3d, roughness: 0.9 });
      const frondMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65, side: THREE.DoubleSide });
      materials.push(sandMat, oceanMat, woodMat, barkMat, frondMat);

      // Sloped golden sand beach cove
      const sand = createTerrainHeightMesh(
        70,
        36,
        Math.round(24 * segScale),
        (x, z) => {
          const shore = z > -2 ? (z + 2) * 0.18 : (z + 2) * 0.35;
          return -1.1 + shore + Math.sin(x * 0.2) * 0.18;
        },
        sandMat,
        geometries,
      );
      sand.position.z = 6;
      rootGroup.add(sand);

      // Animated 3D ocean surface
      const seaSegs = Math.round(30 * segScale);
      const oceanGeo = new THREE.PlaneGeometry(90, 60, seaSegs, seaSegs);
      oceanGeo.rotateX(-Math.PI / 2);
      geometries.push(oceanGeo);
      const ocean = new THREE.Mesh(oceanGeo, oceanMat);
      ocean.position.set(0, -1.25, -24);
      rootGroup.add(ocean);

      // Wooden pier extending into lagoon
      const pierGroup = new THREE.Group();
      const deckGeo = new THREE.BoxGeometry(2.4, 0.18, 9.5);
      const postGeo = new THREE.CylinderGeometry(0.11, 0.11, 2.2, 6);
      geometries.push(deckGeo, postGeo);
      const deck = new THREE.Mesh(deckGeo, woodMat);
      deck.position.set(4.5, -0.35, -7);
      pierGroup.add(deck);
      for (let p = 0; p < 4; p += 1) {
        for (const ox of [-1.0, 1.0]) {
          const post = new THREE.Mesh(postGeo, woodMat);
          post.position.set(4.5 + ox, -1.2, -3.2 - p * 2.5);
          pierGroup.add(post);
        }
      }
      rootGroup.add(pierGroup);

      // Swaying tropical palms framing left & right cove edges
      const palmCrowns: Array<{ crown: THREE.Group; phase: number }> = [];
      const palmSpots = [
        [-6.5, -4.5],
        [-9.2, -7.8],
        [7.4, -5.2],
        [9.8, -9.2],
      ];
      palmSpots.forEach(([px, pz], idx) => {
        const { root, crown } = buildPalmTree(5.6 + idx * 0.5, barkMat, frondMat, geometries);
        root.position.set(px, -0.7, pz);
        root.rotation.y = px < 0 ? 0.5 : -2.4;
        rootGroup.add(root);
        palmCrowns.push({ crown, phase: idx * 1.1 });
      });

      // Glowing tropical sun sphere on horizon
      const sunGeo = new THREE.SphereGeometry(3.2, 16, 12);
      const sunMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, fog: false });
      geometries.push(sunGeo);
      materials.push(sunMat);
      const sunOrb = new THREE.Mesh(sunGeo, sunMat);
      sunOrb.position.set(16, 11, -55);
      rootGroup.add(sunOrb);

      const clouds = addDriftingClouds(rootGroup, isLow ? 3 : 6, 0xffffff, 0.72, 11, 17, 32, geometries, materials);

      updaters.push((t) => {
        const pos = oceanGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i += 1) {
          const vx = pos.getX(i);
          const vz = pos.getZ(i);
          const wave = Math.sin(vx * 0.35 + t * 1.8) * 0.16 + Math.cos(vz * 0.45 + t * 2.2) * 0.14;
          pos.setY(i, wave);
        }
        pos.needsUpdate = true;
        if (!isLow) oceanGeo.computeVertexNormals();

        for (let i = 0; i < palmCrowns.length; i += 1) {
          palmCrowns[i].crown.rotation.z = Math.sin(t * 1.6 + palmCrowns[i].phase) * 0.08;
        }
        for (let i = 0; i < clouds.length; i += 1) {
          const c = clouds[i];
          const a = c.baseAngle + t * c.speed;
          c.group.position.set(Math.sin(a) * c.radius, c.y, -Math.cos(a) * c.radius);
          c.group.lookAt(0, c.y, 0);
        }
      });
      break;
    }

    case 'world3d_waterfall_world': {
      scene.fog = new THREE.FogExp2(0x064e3b, 0.02);
      hemiLight.color.setHex(0x99f6e4);
      hemiLight.groundColor.setHex(0x042f2e);
      sunLight.color.setHex(0xd1fae5);

      const cliffMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.94 });
      const waterTex = createCanvasTexture(bundle.detailCanvas, 1, 2);
      textures.push(waterTex);
      const fallMat = new THREE.MeshStandardMaterial({
        map: waterTex,
        color: 0xe0f2fe,
        emissive: 0x0891b2,
        emissiveIntensity: 0.35,
        roughness: 0.2,
        transparent: true,
        opacity: 0.88,
      });
      const poolMat = new THREE.MeshPhysicalMaterial({
        color: 0x14b8a6,
        roughness: 0.12,
        clearcoat: 0.95,
      });
      const fernMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7 });
      materials.push(cliffMat, fallMat, poolMat, fernMat);

      // Emerald plunge pool floor
      const poolGeo = new THREE.CircleGeometry(28, 32);
      poolGeo.rotateX(-Math.PI / 2);
      geometries.push(poolGeo);
      const pool = new THREE.Mesh(poolGeo, poolMat);
      pool.position.set(0, -1.2, -10);
      pool.receiveShadow = true;
      rootGroup.add(pool);

      // Amphitheater basalt cliff walls
      const cliffGeo = new THREE.BoxGeometry(10, 18, 6);
      geometries.push(cliffGeo);
      const cliffOffsets: Array<[number, number, number, number]> = [
        [0, 6.5, -20, 0],
        [-9.5, 5.5, -17, 0.35],
        [9.5, 5.5, -17, -0.35],
        [-16, 4.5, -10, 0.8],
        [16, 4.5, -10, -0.8],
      ];
      cliffOffsets.forEach(([x, y, z, ry]) => {
        const c = new THREE.Mesh(cliffGeo, cliffMat);
        c.position.set(x, y, z);
        c.rotation.y = ry;
        c.castShadow = true;
        c.receiveShadow = true;
        rootGroup.add(c);
      });

      // Multi-ribbon cascading waterfalls
      const fallGeo = new THREE.PlaneGeometry(5.6, 15, 8, 12);
      const sideFallGeo = new THREE.PlaneGeometry(2.4, 13, 4, 8);
      geometries.push(fallGeo, sideFallGeo);
      const mainFall = new THREE.Mesh(fallGeo, fallMat);
      mainFall.position.set(0, 6.2, -16.7);
      const leftFall = new THREE.Mesh(sideFallGeo, fallMat);
      leftFall.position.set(-7.5, 5.4, -14.2);
      leftFall.rotation.y = 0.35;
      rootGroup.add(mainFall, leftFall);

      // Rising splash mist particles at plunge pool base
      const mistCount = Math.round(140 * segScale);
      const mistGeo = new THREE.BufferGeometry();
      const mistPos = new Float32Array(mistCount * 3);
      for (let i = 0; i < mistCount; i += 1) {
        mistPos[i * 3] = (seededRand(i * 11) - 0.5) * 10;
        mistPos[i * 3 + 1] = -1 + seededRand(i * 7) * 3.8;
        mistPos[i * 3 + 2] = -13.5 - seededRand(i * 13) * 3.5;
      }
      mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
      const mistMat = new THREE.PointsMaterial({ color: 0xecfeff, size: 0.36, transparent: true, opacity: 0.5 });
      geometries.push(mistGeo);
      materials.push(mistMat);
      const mist = new THREE.Points(mistGeo, mistMat);
      rootGroup.add(mist);

      // Swaying cliff bushes
      const bushGeo = new THREE.DodecahedronGeometry(1.1, 0);
      geometries.push(bushGeo);
      const bushes: THREE.Mesh[] = [];
      for (let i = 0; i < 8; i += 1) {
        const b = new THREE.Mesh(bushGeo, fernMat);
        b.position.set(-12 + i * 3.4, -0.5 + (i % 2) * 2.5, -14 - (i % 3));
        b.scale.set(1.2, 0.8, 1);
        rootGroup.add(b);
        bushes.push(b);
      }

      updaters.push((t) => {
        waterTex.offset.y = -(t * 0.9) % 1;
        const arr = mistGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < mistCount; i += 1) {
          let y = arr.getY(i) + 0.032;
          if (y > 2.8) y = -1.0;
          arr.setY(i, y);
        }
        arr.needsUpdate = true;
        for (let i = 0; i < bushes.length; i += 1) {
          bushes[i].rotation.z = Math.sin(t * 1.8 + i) * 0.05;
        }
      });
      break;
    }

    case 'world3d_paris_evening': {
      scene.fog = new THREE.FogExp2(0x3b1738, 0.015);
      hemiLight.color.setHex(0xfda4af);
      hemiLight.groundColor.setHex(0x18181b);
      sunLight.color.setHex(0xfdba74);
      sunLight.intensity = 1.4;

      const stoneMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.85 });
      const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a2433, roughness: 0.55, metalness: 0.72 });
      const bldgMat = new THREE.MeshStandardMaterial({ map: detailTex, roughness: 0.75 });
      const seineMat = new THREE.MeshPhysicalMaterial({ color: 0x172554, roughness: 0.14, clearcoat: 0.9 });
      const glowGoldMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      materials.push(stoneMat, ironMat, bldgMat, seineMat, glowGoldMat);

      // Champs de Mars stone promenade + Seine foreground
      const plazaGeo = new THREE.PlaneGeometry(76, 44);
      plazaGeo.rotateX(-Math.PI / 2);
      const seineGeo = new THREE.PlaneGeometry(76, 20);
      seineGeo.rotateX(-Math.PI / 2);
      geometries.push(plazaGeo, seineGeo);
      const plaza = new THREE.Mesh(plazaGeo, stoneMat);
      plaza.position.set(0, -1.2, -26);
      plaza.receiveShadow = true;
      const seine = new THREE.Mesh(seineGeo, seineMat);
      seine.position.set(0, -1.25, 2);
      rootGroup.add(plaza, seine);

      // Multi-part 3D Eiffel Tower (4 flared legs, 3 decks, lattice spire & beacon)
      const eiffel = new THREE.Group();
      const legGeo = new THREE.CylinderGeometry(0.28, 0.72, 11, 4);
      const upperGeo = new THREE.CylinderGeometry(0.18, 0.78, 12, 4);
      const deck1Geo = new THREE.BoxGeometry(4.4, 0.45, 4.4);
      const deck2Geo = new THREE.BoxGeometry(2.4, 0.4, 2.4);
      const spireGeo = new THREE.CylinderGeometry(0.05, 0.25, 5.5, 6);
      const beaconGeo = new THREE.SphereGeometry(0.32, 8, 8);
      geometries.push(legGeo, upperGeo, deck1Geo, deck2Geo, spireGeo, beaconGeo);

      const legSigns: Array<[number, number]> = [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ];
      legSigns.forEach(([sx, sz]) => {
        const leg = new THREE.Mesh(legGeo, ironMat);
        leg.position.set(sx * 1.9, 4.1, sz * 1.9);
        leg.rotation.z = sx * 0.22;
        leg.rotation.x = -sz * 0.22;
        leg.castShadow = true;
        eiffel.add(leg);
      });
      const deck1 = new THREE.Mesh(deck1Geo, ironMat);
      deck1.position.y = 8.4;
      const upperShaft = new THREE.Mesh(upperGeo, ironMat);
      upperShaft.position.y = 14.2;
      upperShaft.rotation.y = Math.PI / 4;
      const deck2 = new THREE.Mesh(deck2Geo, ironMat);
      deck2.position.y = 19.6;
      const spire = new THREE.Mesh(spireGeo, ironMat);
      spire.position.y = 22.4;
      const beacon = new THREE.Mesh(beaconGeo, glowGoldMat);
      beacon.position.y = 25.2;
      eiffel.add(deck1, upperShaft, deck2, spire, beacon);
      eiffel.position.set(5.5, -1.2, -24);
      rootGroup.add(eiffel);

      // Haussmann perimeter blocks with lit golden windows
      const blockGeo = new THREE.BoxGeometry(5.5, 6.5, 4.2);
      geometries.push(blockGeo);
      for (let i = 0; i < 8; i += 1) {
        const bx = -22 + i * 6.4;
        if (Math.abs(bx - 5.5) < 4.5) continue;
        const b = new THREE.Mesh(blockGeo, bldgMat);
        b.position.set(bx, 2.0, -32 - (i % 2) * 4);
        rootGroup.add(b);
      }

      // Sparkling twilight lights clinging to Eiffel Tower
      const sparkleCount = Math.round(120 * segScale);
      const spGeo = new THREE.BufferGeometry();
      const spPos = new Float32Array(sparkleCount * 3);
      for (let i = 0; i < sparkleCount; i += 1) {
        const hRatio = seededRand(i * 11);
        const spread = (1 - hRatio * 0.82) * 3.1;
        spPos[i * 3] = 5.5 + (seededRand(i * 7) - 0.5) * spread;
        spPos[i * 3 + 1] = -0.2 + hRatio * 23;
        spPos[i * 3 + 2] = -24 + (seededRand(i * 13) - 0.5) * spread;
      }
      spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
      const spMat = new THREE.PointsMaterial({ color: 0xfde047, size: 0.24, transparent: true, opacity: 0.85 });
      geometries.push(spGeo);
      materials.push(spMat);
      rootGroup.add(new THREE.Points(spGeo, spMat));

      updaters.push((t) => {
        spMat.opacity = 0.55 + 0.45 * Math.abs(Math.sin(t * 2.8));
        beacon.scale.setScalar(0.85 + Math.sin(t * 4) * 0.3);
        sunLight.intensity = 1.25 + Math.sin(t * 0.4) * 0.15;
      });
      break;
    }

    case 'world3d_dubai_skyline': {
      scene.fog = new THREE.FogExp2(0x431407, 0.013);
      hemiLight.color.setHex(0xfde68a);
      hemiLight.groundColor.setHex(0x0f172a);
      sunLight.color.setHex(0xf59e0b);
      sunLight.intensity = 2.0;

      const towerMat = new THREE.MeshStandardMaterial({ map: detailTex, roughness: 0.25, metalness: 0.78 });
      const burjMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.22, metalness: 0.85 });
      const marinaMat = new THREE.MeshPhysicalMaterial({ color: 0x0c192c, roughness: 0.12, clearcoat: 1.0 });
      const deckMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.8 });
      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      materials.push(towerMat, burjMat, marinaMat, deckMat, beaconMat);

      const marinaGeo = new THREE.PlaneGeometry(86, 86);
      marinaGeo.rotateX(-Math.PI / 2);
      geometries.push(marinaGeo);
      const marina = new THREE.Mesh(marinaGeo, marinaMat);
      marina.position.set(0, -1.2, -16);
      rootGroup.add(marina);

      // Waterfront marble promenade
      const promGeo = new THREE.BoxGeometry(50, 0.5, 10);
      geometries.push(promGeo);
      const prom = new THREE.Mesh(promGeo, deckMat);
      prom.position.set(0, -1.0, -7);
      rootGroup.add(prom);

      // Tapered stepped Burj spire landmark
      const burj = new THREE.Group();
      const tiers = 7;
      for (let i = 0; i < tiers; i += 1) {
        const radius = 1.9 * (1 - i * 0.125);
        const h = 4.2;
        const g = new THREE.CylinderGeometry(radius * 0.86, radius, h, 6);
        geometries.push(g);
        const seg = new THREE.Mesh(g, burjMat);
        seg.position.y = i * 3.8 + 2.0;
        seg.castShadow = true;
        burj.add(seg);
      }
      const spireGeo = new THREE.CylinderGeometry(0.04, 0.22, 6, 6);
      geometries.push(spireGeo);
      const spire = new THREE.Mesh(spireGeo, beaconMat);
      spire.position.y = tiers * 3.8 + 2.6;
      burj.add(spire);
      burj.position.set(-6.5, -1.2, -26);
      rootGroup.add(burj);

      // Instanced Dubai Marina luxury skyscrapers
      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      geometries.push(boxGeo);
      const bldgCount = Math.round(28 * segScale);
      const city = new THREE.InstancedMesh(boxGeo, towerMat, bldgCount);
      for (let i = 0; i < bldgCount; i += 1) {
        const bx = -24 + i * (48 / bldgCount) + (seededRand(i * 5) - 0.5) * 1.5;
        const bz = -20 - seededRand(i * 11) * 18;
        const bh = 8 + seededRand(i * 17) * 18;
        _dummyObj.position.set(bx, bh / 2 - 1.2, bz);
        _dummyObj.scale.set(2.1 + seededRand(i) * 1.4, bh, 2.1 + seededRand(i * 3) * 1.4);
        _dummyObj.rotation.set(0, seededRand(i * 9) * 0.3, 0);
        _dummyObj.updateMatrix();
        city.setMatrixAt(i, _dummyObj.matrix);
      }
      city.instanceMatrix.needsUpdate = true;
      rootGroup.add(city);

      const clouds = addDriftingClouds(rootGroup, isLow ? 3 : 6, 0xfdba74, 0.38, 16, 24, 34, geometries, materials);

      updaters.push((t) => {
        spire.scale.y = 0.94 + Math.sin(t * 2.5) * 0.08;
        sunLight.intensity = 1.85 + Math.sin(t * 0.45) * 0.25;
        for (let i = 0; i < clouds.length; i += 1) {
          const c = clouds[i];
          const a = c.baseAngle + t * c.speed;
          c.group.position.set(Math.sin(a) * c.radius, c.y, -Math.cos(a) * c.radius);
          c.group.lookAt(0, c.y, 0);
        }
      });
      break;
    }

    case 'world3d_london_city': {
      scene.fog = new THREE.FogExp2(0x13263d, 0.017);
      hemiLight.color.setHex(0x93c5fd);
      hemiLight.groundColor.setHex(0x0f172a);
      sunLight.color.setHex(0xe0f2fe);
      sunLight.intensity = 1.45;

      const thamesMat = new THREE.MeshPhysicalMaterial({ color: 0x0c243c, roughness: 0.14, clearcoat: 0.92 });
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7c6f5b, roughness: 0.85 });
      const roofSlateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
      const clockGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const bldgMat = new THREE.MeshStandardMaterial({ map: detailTex, roughness: 0.75 });
      materials.push(thamesMat, stoneMat, roofSlateMat, clockGlowMat, bldgMat);

      const riverGeo = new THREE.PlaneGeometry(90, 90);
      riverGeo.rotateX(-Math.PI / 2);
      geometries.push(riverGeo);
      const river = new THREE.Mesh(riverGeo, thamesMat);
      river.position.set(0, -1.25, -14);
      rootGroup.add(river);

      // Elizabeth Tower (Big Ben) + Palace of Westminster silhouette
      const londonLandmark = new THREE.Group();
      const palaceGeo = new THREE.BoxGeometry(16, 4.5, 4.5);
      const shaftGeo = new THREE.BoxGeometry(2.6, 14, 2.6);
      const spireGeo = new THREE.ConeGeometry(1.9, 4.8, 4);
      const dialGeo = new THREE.CircleGeometry(0.9, 16);
      geometries.push(palaceGeo, shaftGeo, spireGeo, dialGeo);

      const palace = new THREE.Mesh(palaceGeo, stoneMat);
      palace.position.set(2, 1.0, -24);
      const shaft = new THREE.Mesh(shaftGeo, stoneMat);
      shaft.position.set(8.5, 5.8, -23.5);
      const roof = new THREE.Mesh(spireGeo, roofSlateMat);
      roof.position.set(8.5, 15.2, -23.5);
      roof.rotation.y = Math.PI / 4;
      const dial = new THREE.Mesh(dialGeo, clockGlowMat);
      dial.position.set(8.5, 10.6, -22.15);
      londonLandmark.add(palace, shaft, roof, dial);
      rootGroup.add(londonLandmark);

      // Arched Westminster Bridge + warm Victorian lamp orbs
      const bridgeDeckGeo = new THREE.BoxGeometry(34, 0.7, 3.2);
      const pillarGeo = new THREE.BoxGeometry(1.4, 3.2, 3.4);
      const lampGeo = new THREE.SphereGeometry(0.24, 8, 8);
      geometries.push(bridgeDeckGeo, pillarGeo, lampGeo);

      const bridgeDeck = new THREE.Mesh(bridgeDeckGeo, stoneMat);
      bridgeDeck.position.set(-2, 0.2, -13);
      rootGroup.add(bridgeDeck);
      for (let i = 0; i < 6; i += 1) {
        const lx = -14 + i * 5.6;
        const pillar = new THREE.Mesh(pillarGeo, stoneMat);
        pillar.position.set(lx, -0.8, -13);
        const lamp = new THREE.Mesh(lampGeo, clockGlowMat);
        lamp.position.set(lx, 1.35, -11.7);
        rootGroup.add(pillar, lamp);
      }

      // City skyline blocks across far bank
      const towerGeo = new THREE.BoxGeometry(3.4, 9.5, 3.4);
      geometries.push(towerGeo);
      for (let i = 0; i < 6; i += 1) {
        const b = new THREE.Mesh(towerGeo, bldgMat);
        b.position.set(-22 + i * 5.2, 3.2, -28 - (i % 2) * 4);
        b.scale.y = 0.7 + seededRand(i * 11) * 0.8;
        rootGroup.add(b);
      }

      const clouds = addDriftingClouds(rootGroup, isLow ? 3 : 6, 0x94a3b8, 0.5, 12, 18, 30, geometries, materials);

      updaters.push((t) => {
        for (let i = 0; i < clouds.length; i += 1) {
          const c = clouds[i];
          const a = c.baseAngle + t * c.speed;
          c.group.position.set(Math.sin(a) * c.radius, c.y, -Math.cos(a) * c.radius);
          c.group.lookAt(0, c.y, 0);
        }
      });
      break;
    }

    case 'world3d_underwater_world': {
      scene.fog = new THREE.FogExp2(0x064e63, 0.032);
      hemiLight.color.setHex(0x67e8f9);
      hemiLight.groundColor.setHex(0x042f2e);
      sunLight.color.setHex(0xa5f3fc);
      sunLight.intensity = 1.75;

      const seabedMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.92 });
      const coralPinkMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.6 });
      const coralTealMat = new THREE.MeshStandardMaterial({ color: 0x2dd4bf, roughness: 0.6 });
      const fishMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35, metalness: 0.25 });
      materials.push(seabedMat, coralPinkMat, coralTealMat, fishMat);

      const seabed = createTerrainHeightMesh(
        64,
        64,
        Math.round(28 * segScale),
        (x, z) => -1.8 + Math.sin(x * 0.25) * 0.45 + Math.cos(z * 0.22) * 0.45,
        seabedMat,
        geometries,
      );
      rootGroup.add(seabed);

      // Volumetric sunbeams piercing down through ocean water
      const rayMat = new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.11,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const rayGeo = new THREE.ConeGeometry(2.6, 22, 12, 1, true);
      materials.push(rayMat);
      geometries.push(rayGeo);
      const beams: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i += 1) {
        const beam = new THREE.Mesh(rayGeo, rayMat);
        beam.position.set(-7 + i * 4.8, 8, -9 - (i % 2) * 4);
        beam.rotation.z = -0.18 + i * 0.05;
        rootGroup.add(beam);
        beams.push(beam);
      }

      // Multi-branch 3D coral colonies
      const branchGeo = new THREE.CylinderGeometry(0.14, 0.28, 1.8, 6);
      geometries.push(branchGeo);
      for (let i = 0; i < 12; i += 1) {
        const cluster = new THREE.Group();
        const mat = i % 2 === 0 ? coralPinkMat : coralTealMat;
        for (let b = 0; b < 3; b += 1) {
          const br = new THREE.Mesh(branchGeo, mat);
          br.position.set((b - 1) * 0.35, 0.7, 0);
          br.rotation.z = (b - 1) * 0.35;
          cluster.add(br);
        }
        cluster.position.set((seededRand(i * 7) - 0.5) * 20, -1.5, -5 - seededRand(i * 11) * 14);
        cluster.scale.setScalar(0.8 + seededRand(i) * 0.9);
        rootGroup.add(cluster);
      }

      // Animated schooling fish (InstancedMesh)
      const fishGeo = new THREE.ConeGeometry(0.18, 0.68, 5);
      fishGeo.rotateX(Math.PI / 2);
      geometries.push(fishGeo);
      const fishCount = Math.round(28 * segScale);
      const fishSchool = new THREE.InstancedMesh(fishGeo, fishMat, fishCount);
      rootGroup.add(fishSchool);

      // Rising 3D bubbles
      const bubbleCount = Math.round(130 * segScale);
      const bubGeo = new THREE.BufferGeometry();
      const bubPos = new Float32Array(bubbleCount * 3);
      for (let i = 0; i < bubbleCount; i += 1) {
        bubPos[i * 3] = (seededRand(i * 7) - 0.5) * 22;
        bubPos[i * 3 + 1] = -2 + seededRand(i * 13) * 14;
        bubPos[i * 3 + 2] = -3 - seededRand(i * 17) * 16;
      }
      bubGeo.setAttribute('position', new THREE.BufferAttribute(bubPos, 3));
      const bubMat = new THREE.PointsMaterial({ color: 0xcffafe, size: 0.18, transparent: true, opacity: 0.72 });
      geometries.push(bubGeo);
      materials.push(bubMat);
      rootGroup.add(new THREE.Points(bubGeo, bubMat));

      updaters.push((t) => {
        for (let i = 0; i < fishCount; i += 1) {
          const angle = t * (0.45 + (i % 5) * 0.08) + i * 0.45;
          const r = 4.5 + (i % 4) * 2.2;
          const x = Math.cos(angle) * r;
          const z = -9 + Math.sin(angle) * r * 0.65;
          const y = 0.5 + ((i % 6) - 2.5) * 0.6 + Math.sin(t * 2 + i) * 0.25;
          _dummyObj.position.set(x, y, z);
          _dummyObj.rotation.set(0, -angle, 0);
          _dummyObj.scale.setScalar(1);
          _dummyObj.updateMatrix();
          fishSchool.setMatrixAt(i, _dummyObj.matrix);
        }
        fishSchool.instanceMatrix.needsUpdate = true;

        const arr = bubGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < bubbleCount; i += 1) {
          let y = arr.getY(i) + 0.038;
          if (y > 12) y = -2;
          arr.setY(i, y);
        }
        arr.needsUpdate = true;
        for (let i = 0; i < beams.length; i += 1) {
          beams[i].rotation.z = -0.15 + Math.sin(t * 0.6 + i) * 0.05;
        }
      });
      break;
    }

    case 'world3d_space_environment': {
      scene.fog = new THREE.FogExp2(0x03010a, 0.008);
      hemiLight.color.setHex(0xc4b5fd);
      hemiLight.groundColor.setHex(0x090d1a);
      sunLight.color.setHex(0xe0f2fe);
      sunLight.position.set(18, 12, 14);
      sunLight.intensity = 2.2;

      const planetMat = new THREE.MeshStandardMaterial({ map: detailTex, roughness: 0.55, metalness: 0.1 });
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xd8b4fe,
        roughness: 0.5,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      });
      const asteroidMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 });
      const atmoMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22, side: THREE.BackSide });
      materials.push(planetMat, ringMat, asteroidMat, atmoMat);

      // Hero Ringed Planet
      const planetGroup = new THREE.Group();
      const planetGeo = new THREE.SphereGeometry(5.5, 28, 20);
      const atmoGeo = new THREE.SphereGeometry(5.95, 24, 16);
      const ringGeo = new THREE.RingGeometry(7.2, 11.4, 48);
      ringGeo.rotateX(Math.PI / 2.4);
      geometries.push(planetGeo, atmoGeo, ringGeo);
      planetGroup.add(new THREE.Mesh(planetGeo, planetMat));
      planetGroup.add(new THREE.Mesh(atmoGeo, atmoMat));
      const rings = new THREE.Mesh(ringGeo, ringMat);
      rings.rotation.y = 0.3;
      planetGroup.add(rings);
      planetGroup.position.set(7.5, 3.2, -26);
      rootGroup.add(planetGroup);

      // Orbiting asteroid belt
      const rockGeo = new THREE.DodecahedronGeometry(0.45, 0);
      geometries.push(rockGeo);
      const rockCount = Math.round(90 * segScale);
      const asteroids = new THREE.InstancedMesh(rockGeo, asteroidMat, rockCount);
      rootGroup.add(asteroids);

      // Deep 3D starfield
      const starCount = Math.round(450 * segScale);
      const starGeo = new THREE.BufferGeometry();
      const starPos = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i += 1) {
        const theta = seededRand(i * 11) * Math.PI * 2;
        const phi = Math.acos(2 * seededRand(i * 17) - 1);
        const rad = 42 + seededRand(i * 23) * 35;
        starPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
        starPos[i * 3 + 1] = rad * Math.sin(phi) * Math.sin(theta);
        starPos[i * 3 + 2] = rad * Math.cos(phi);
      }
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.24 });
      geometries.push(starGeo);
      materials.push(starMat);
      const stars = new THREE.Points(starGeo, starMat);
      rootGroup.add(stars);

      updaters.push((t) => {
        planetGroup.rotation.y = t * 0.08;
        stars.rotation.y = t * 0.012;
        for (let i = 0; i < rockCount; i += 1) {
          const ang = t * (0.08 + (i % 5) * 0.02) + (i / rockCount) * Math.PI * 2;
          const dist = 12 + (i % 7) * 1.4;
          _dummyObj.position.set(
            Math.cos(ang) * dist - 1,
            Math.sin(i * 3 + t * 0.3) * 1.4 - 0.5,
            Math.sin(ang) * dist - 16,
          );
          _dummyObj.rotation.set(t * 0.4 + i, t * 0.3 + i, 0);
          _dummyObj.scale.setScalar(0.35 + seededRand(i) * 0.85);
          _dummyObj.updateMatrix();
          asteroids.setMatrixAt(i, _dummyObj.matrix);
        }
        asteroids.instanceMatrix.needsUpdate = true;
      });
      break;
    }

    case 'world3d_luxury_modern_house': {
      scene.fog = new THREE.FogExp2(0x1e1b2e, 0.016);
      hemiLight.color.setHex(0xfef3c7);
      hemiLight.groundColor.setHex(0x292524);
      sunLight.color.setHex(0xfde68a);
      sunLight.intensity = 1.6;

      const marbleMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.3, metalness: 0.08 });
      const walnutMat = new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 0.55 });
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        roughness: 0.08,
        transmission: 0.45,
        transparent: true,
        opacity: 0.45,
      });
      const poolWaterMat = new THREE.MeshPhysicalMaterial({
        color: 0x0ea5e9,
        roughness: 0.1,
        clearcoat: 1.0,
      });
      const coveLightMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
      materials.push(marbleMat, walnutMat, glassMat, poolWaterMat, coveLightMat);

      // Travertine villa deck + cantilevered roof
      const floorGeo = new THREE.BoxGeometry(28, 0.5, 22);
      const roofGeo = new THREE.BoxGeometry(26, 0.6, 16);
      const pillarGeo = new THREE.BoxGeometry(0.8, 7.5, 0.8);
      const glassWallGeo = new THREE.PlaneGeometry(18, 7);
      const coveGeo = new THREE.BoxGeometry(22, 0.14, 0.25);
      geometries.push(floorGeo, roofGeo, pillarGeo, glassWallGeo, coveGeo);

      const floor = new THREE.Mesh(floorGeo, marbleMat);
      floor.position.set(0, -1.25, -8);
      floor.receiveShadow = true;
      const roof = new THREE.Mesh(roofGeo, marbleMat);
      roof.position.set(0, 6.2, -10);
      roof.castShadow = true;
      const cove = new THREE.Mesh(coveGeo, coveLightMat);
      cove.position.set(0, 5.82, -6);
      rootGroup.add(floor, roof, cove);

      for (const px of [-10, 10]) {
        const col = new THREE.Mesh(pillarGeo, walnutMat);
        col.position.set(px, 2.5, -14);
        col.castShadow = true;
        rootGroup.add(col);
      }

      const glassBackdrop = new THREE.Mesh(glassWallGeo, glassMat);
      glassBackdrop.position.set(0, 2.5, -14.2);
      rootGroup.add(glassBackdrop);

      // Infinity pool terrace right-rear
      const poolGeo = new THREE.PlaneGeometry(18, 6.5, 16, 8);
      poolGeo.rotateX(-Math.PI / 2);
      geometries.push(poolGeo);
      const pool = new THREE.Mesh(poolGeo, poolWaterMat);
      pool.position.set(0, -0.95, -18.5);
      rootGroup.add(pool);

      // Minimalist designer lounge sofa + walnut table
      const sofaGeo = new THREE.BoxGeometry(5.2, 0.9, 1.6);
      const backGeo = new THREE.BoxGeometry(5.2, 0.9, 0.4);
      const tableGeo = new THREE.CylinderGeometry(1.1, 1.1, 0.45, 20);
      geometries.push(sofaGeo, backGeo, tableGeo);
      const sofa = new THREE.Mesh(sofaGeo, marbleMat);
      sofa.position.set(-4.5, -0.55, -9.5);
      const sofaBack = new THREE.Mesh(backGeo, marbleMat);
      sofaBack.position.set(-4.5, 0.1, -10.1);
      const table = new THREE.Mesh(tableGeo, walnutMat);
      table.position.set(-4.5, -0.75, -7.2);
      rootGroup.add(sofa, sofaBack, table);

      updaters.push((t) => {
        const pos = poolGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i += 1) {
          pos.setY(i, Math.sin(pos.getX(i) * 0.9 + t * 2.1) * 0.04);
        }
        pos.needsUpdate = true;
        sunLight.intensity = 1.45 + Math.sin(t * 0.6) * 0.2;
      });
      break;
    }

    case 'world3d_futuristic_city':
    default: {
      scene.fog = new THREE.FogExp2(0x160c38, 0.016);
      hemiLight.color.setHex(0x38bdf8);
      hemiLight.groundColor.setHex(0x3b0764);
      sunLight.color.setHex(0xc084fc);
      sunLight.intensity = 1.6;

      const deckMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.35, metalness: 0.72 });
      const towerMat = new THREE.MeshStandardMaterial({ map: detailTex, roughness: 0.2, metalness: 0.85 });
      const neonCyanMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
      const neonMagentaMat = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
      materials.push(deckMat, towerMat, neonCyanMat, neonMagentaMat);

      const deckGeo = new THREE.PlaneGeometry(80, 80);
      deckGeo.rotateX(-Math.PI / 2);
      geometries.push(deckGeo);
      const deck = new THREE.Mesh(deckGeo, deckMat);
      deck.position.set(0, -1.25, -16);
      rootGroup.add(deck);

      // Curved futuristic megatowers + illuminated holographic landing rings
      const cylGeo = new THREE.CylinderGeometry(1.4, 2.2, 16, 12);
      const ringGeo = new THREE.TorusGeometry(6.2, 0.14, 8, 40);
      ringGeo.rotateX(Math.PI / 2);
      const bridgeGeo = new THREE.BoxGeometry(16, 0.6, 1.8);
      geometries.push(cylGeo, ringGeo, bridgeGeo);

      const holoRing = new THREE.Mesh(ringGeo, neonCyanMat);
      holoRing.position.set(0, -0.95, -9);
      const skyBridge = new THREE.Mesh(bridgeGeo, towerMat);
      skyBridge.position.set(0, 7.5, -22);
      rootGroup.add(holoRing, skyBridge);

      const towerSpecs: Array<[number, number, number]> = [
        [-11, -22, 1.3],
        [11, -22, 1.4],
        [-20, -28, 1.1],
        [20, -28, 1.2],
        [-5, -34, 1.7],
        [6, -32, 1.5],
      ];
      towerSpecs.forEach(([tx, tz, sc]) => {
        const m = new THREE.Mesh(cylGeo, towerMat);
        m.position.set(tx, 6.5 * sc, tz);
        m.scale.set(sc * 0.9, sc, sc * 0.9);
        rootGroup.add(m);
      });

      // Flying autonomous sky vehicles cruising between towers
      const shipGeo = new THREE.ConeGeometry(0.32, 1.2, 4);
      shipGeo.rotateX(Math.PI / 2);
      geometries.push(shipGeo);
      const craftCount = isLow ? 6 : 12;
      const crafts: Array<{ mesh: THREE.Mesh; speed: number; radius: number; y: number; offset: number }> = [];
      for (let i = 0; i < craftCount; i += 1) {
        const craft = new THREE.Mesh(shipGeo, i % 2 === 0 ? neonCyanMat : neonMagentaMat);
        rootGroup.add(craft);
        crafts.push({
          mesh: craft,
          speed: 0.35 + seededRand(i * 7) * 0.45,
          radius: 9 + (i % 4) * 4.5,
          y: 3.5 + (i % 5) * 1.9,
          offset: i * 1.3,
        });
      }

      updaters.push((t) => {
        for (let i = 0; i < crafts.length; i += 1) {
          const c = crafts[i];
          const ang = t * c.speed + c.offset;
          const x = Math.cos(ang) * c.radius;
          const z = -18 + Math.sin(ang) * (c.radius * 0.65);
          _tmpVec.set(x, c.y + Math.sin(t * 2 + i) * 0.22, z);
          c.mesh.position.copy(_tmpVec);
          c.mesh.rotation.y = -ang;
        }
        holoRing.rotation.z = t * 0.2;
      });
      break;
    }
  }

  return {
    scene,
    sunLight,
    hemiLight,
    update: (elapsedSec: number) => {
      for (let i = 0; i < updaters.length; i += 1) {
        updaters[i](elapsedSec);
      }
    },
    dispose: () => {
      for (let i = 0; i < geometries.length; i += 1) {
        geometries[i].dispose();
      }
      for (let i = 0; i < materials.length; i += 1) {
        materials[i].dispose();
      }
      for (let i = 0; i < textures.length; i += 1) {
        textures[i].dispose();
      }
      scene.clear();
    },
  };
}
