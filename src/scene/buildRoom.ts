import * as THREE from 'three';
import type { DiwanTextures } from './textures.ts';

export const TABLE_TOP_Y = 0.62;
export const BENCH_SEAT_Y = 0.54;
export const BUZZER_WORLD_POS = new THREE.Vector3(0, TABLE_TOP_Y, 0.34);

export interface SteamParticle {
  sprite: THREE.Sprite;
  origin: THREE.Vector3;
  phase: number;
  speed: number;
  baseScale: number;
}

export interface RoomHandles {
  group: THREE.Group;
  buzzerCap: THREE.Mesh;
  buzzerCapMat: THREE.MeshPhysicalMaterial;
  buzzerHitProxy: THREE.Mesh;
  buzzerLight: THREE.PointLight;
  lanternLight: THREE.PointLight;
  lanternFlame: THREE.Mesh;
  steamParticles: SteamParticle[];
  // Proverb-specific tabletop props
  nescafeProp: {
    group: THREE.Group;
    mug: THREE.Group;
    puddle: THREE.Mesh;
  };
  maqlubaProp: THREE.Group;
  drumProp: THREE.Group;
  mirrorNotebookProp: THREE.Group;
  goldenStarProp: THREE.Group;
}

function createArchFrameGeometry(
  outerW: number,
  outerH: number,
  innerW: number,
  archSpringY: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-outerW / 2, 0);
  shape.lineTo(outerW / 2, 0);
  shape.lineTo(outerW / 2, outerH);
  shape.lineTo(-outerW / 2, outerH);
  shape.closePath();

  const hole = new THREE.Path();
  const r = innerW / 2;
  hole.moveTo(-r, 0);
  hole.lineTo(-r, archSpringY);
  hole.absarc(0, archSpringY, r, Math.PI, 0, true);
  hole.lineTo(r, 0);
  hole.closePath();
  shape.holes.push(hole);

  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 24,
  });
}

function createLathePot(scale = 1, mat: THREE.Material): THREE.Mesh {
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.11 * scale, 0),
    new THREE.Vector2(0.16 * scale, 0.1 * scale),
    new THREE.Vector2(0.15 * scale, 0.2 * scale),
    new THREE.Vector2(0.075 * scale, 0.28 * scale),
    new THREE.Vector2(0.095 * scale, 0.34 * scale),
    new THREE.Vector2(0.07 * scale, 0.34 * scale),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createSteamCluster(
  parent: THREE.Object3D,
  steamTex: THREE.Texture,
  origin: THREE.Vector3,
  count: number,
  baseScale: number,
  bucket: SteamParticle[],
): void {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({
      map: steamTex,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(origin);
    sprite.scale.setScalar(baseScale);
    parent.add(sprite);
    bucket.push({
      sprite,
      origin: origin.clone(),
      phase: i / count + Math.random() * 0.25,
      speed: 0.34 + i * 0.06,
      baseScale,
    });
  }
}

export function buildDiwanRoom(textures: DiwanTextures): RoomHandles {
  const group = new THREE.Group();
  const steamParticles: SteamParticle[] = [];

  // Shared PBR materials with clear roughness/metalness contrast
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneColor,
    bumpMap: textures.stoneBump,
    bumpScale: 0.035,
    roughness: 0.88,
    metalness: 0.0,
  });

  const stoneTrimMat = new THREE.MeshStandardMaterial({
    color: 0xc9a97c,
    roughness: 0.78,
    metalness: 0.0,
  });

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.floorColor,
    roughness: 0.76,
    metalness: 0.04,
  });

  const walnutMat = new THREE.MeshStandardMaterial({
    map: textures.woodColor,
    roughness: 0.42,
    metalness: 0.06,
  });

  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x351e0f,
    roughness: 0.52,
    metalness: 0.05,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a843,
    roughness: 0.24,
    metalness: 0.9,
  });

  const clayMat = new THREE.MeshStandardMaterial({
    color: 0xa45836,
    roughness: 0.86,
    metalness: 0.02,
  });

  const clayDarkMat = new THREE.MeshStandardMaterial({
    color: 0x6f432b,
    roughness: 0.82,
    metalness: 0.02,
  });

  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xc46d3b,
    roughness: 0.28,
    metalness: 0.85,
  });

  // 1. Floor (y = 0)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(11, 10), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 1.2);
  floor.receiveShadow = true;
  group.add(floor);

  // 2. Woven Palestinian Tatreez Rug (y = 0.02 to avoid Z-fighting)
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.025, 3.1),
    new THREE.MeshStandardMaterial({ map: textures.rugColor, roughness: 0.94, metalness: 0 }),
  );
  rug.position.set(0, 0.015, -0.05);
  rug.receiveShadow = true;
  group.add(rug);

  // 3. Back Limestone Wall & 3 Sculpted Recessed Arches
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.6, 0.25), stoneMat);
  backWall.position.set(0, 2.3, -2.65);
  backWall.receiveShadow = true;
  group.add(backWall);

  // Center grand arch framing the Hajj & Hajjeh
  const centerArch = new THREE.Mesh(createArchFrameGeometry(3.6, 4.4, 2.75, 2.05, 0.42), stoneMat);
  centerArch.position.set(0, 0, -2.52);
  centerArch.receiveShadow = true;
  centerArch.castShadow = true;
  group.add(centerArch);

  // Side recessed arches (left = pottery niche, right = golden-hour window)
  const leftArch = new THREE.Mesh(createArchFrameGeometry(2.6, 4.4, 1.65, 1.9, 0.42), stoneMat);
  leftArch.position.set(-3.1, 0, -2.52);
  leftArch.receiveShadow = true;
  group.add(leftArch);

  const rightArch = new THREE.Mesh(createArchFrameGeometry(2.6, 4.4, 1.65, 1.9, 0.42), stoneMat);
  rightArch.position.set(3.1, 0, -2.52);
  rightArch.receiveShadow = true;
  group.add(rightArch);

  // Side walls enclosing the cozy diwan
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.6, 9), stoneMat);
  leftWall.position.set(-4.5, 2.3, 1.5);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.6, 9), stoneMat);
  rightWall.position.set(4.5, 2.3, 1.5);
  rightWall.receiveShadow = true;
  group.add(rightWall);

  // Ceiling & warm dark timber crossbeams
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 9),
    new THREE.MeshStandardMaterial({ color: 0x2c1f14, roughness: 0.92 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 4.2, 1.5);
  group.add(ceiling);

  for (const bz of [-2.0, -0.4, 1.2]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.22, 0.24), darkWoodMat);
    beam.position.set(0, 4.05, bz);
    group.add(beam);
  }

  // Framed tatreez tapestry centered behind the bench
  const tapestryFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.48, 0.05), darkWoodMat);
  tapestryFrame.position.set(0, 1.95, -2.5);
  group.add(tapestryFrame);
  const tapestryCloth = new THREE.Mesh(
    new THREE.PlaneGeometry(1.02, 1.32),
    new THREE.MeshStandardMaterial({ map: textures.tapestry, roughness: 0.9 }),
  );
  tapestryCloth.position.set(0, 1.95, -2.47);
  group.add(tapestryCloth);

  // Hanging brass lantern inside the center arch
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(0, 3.05, -2.02);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 8), brassMat);
  chain.position.y = 0.28;
  lanternGroup.add(chain);

  const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.2, 6), brassMat);
  lCap.position.y = 0.04;
  lanternGroup.add(lCap);

  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.06, 6), brassMat);
  lBase.position.y = -0.34;
  lanternGroup.add(lBase);

  const lanternFlame = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.09, 0.28, 6),
    new THREE.MeshStandardMaterial({
      color: 0xffd27a,
      emissive: 0xffa630,
      emissiveIntensity: 2.2,
      roughness: 0.25,
    }),
  );
  lanternFlame.position.y = -0.17;
  lanternGroup.add(lanternFlame);

  const lanternLight = new THREE.PointLight(0xffb454, 4.2, 9.5, 1.6);
  lanternLight.position.set(0, -0.18, 0.35);
  lanternGroup.add(lanternLight);
  group.add(lanternGroup);

  // Left niche: wooden shelves + pottery jars
  for (const sy of [1.05, 1.75]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.07, 0.38), walnutMat);
    shelf.position.set(-3.1, sy, -2.35);
    shelf.receiveShadow = true;
    group.add(shelf);
  }
  const pot1 = createLathePot(1.05, clayMat);
  pot1.position.set(-3.38, 1.085, -2.34);
  group.add(pot1);
  const pot2 = createLathePot(0.78, clayDarkMat);
  pot2.position.set(-2.82, 1.085, -2.36);
  group.add(pot2);
  const pot3 = createLathePot(0.92, brassMat);
  pot3.position.set(-3.12, 1.785, -2.35);
  group.add(pot3);

  // Right arch: sunlit Galilean golden-hour window
  const windowBackdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(1.62, 1.85),
    new THREE.MeshBasicMaterial({ map: textures.windowView }),
  );
  windowBackdrop.position.set(3.1, 1.82, -2.5);
  group.add(windowBackdrop);

  // Windowsill + wooden mullions
  const sill = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.1, 0.48), stoneTrimMat);
  sill.position.set(3.1, 0.92, -2.32);
  group.add(sill);
  const lowerWallRight = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.92, 0.38), stoneMat);
  lowerWallRight.position.set(3.1, 0.46, -2.35);
  group.add(lowerWallRight);

  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.82, 0.05), darkWoodMat);
  mullionV.position.set(3.1, 1.83, -2.42);
  group.add(mullionV);
  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.05, 0.05), darkWoodMat);
  mullionH.position.set(3.1, 1.72, -2.42);
  group.add(mullionH);

  // Small clay jug & potted olive herb on the windowsill
  const sillJug = createLathePot(0.82, clayMat);
  sillJug.position.set(2.65, 0.97, -2.26);
  group.add(sillJug);
  const plantPot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.16, 14), clayDarkMat);
  plantPot.position.set(3.45, 1.05, -2.26);
  group.add(plantPot);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f7a38, roughness: 0.72 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), leafMat);
    leaf.scale.set(1.2, 0.7, 0.8);
    leaf.position.set(3.45 + Math.cos(a) * 0.07, 1.18 + (i % 2) * 0.05, -2.26 + Math.sin(a) * 0.06);
    group.add(leaf);
  }

  // 4. Wooden Diwan Bench (z = -1.08)
  const bench = new THREE.Group();
  bench.position.set(0, 0, -1.08);
  const benchBase = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.14, 0.98), walnutMat);
  benchBase.position.y = 0.34;
  benchBase.castShadow = true;
  benchBase.receiveShadow = true;
  bench.add(benchBase);

  for (const lx of [-1.46, 0, 1.46]) {
    for (const lz of [-0.38, 0.38]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.28, 12), darkWoodMat);
      leg.position.set(lx, 0.14, lz);
      leg.castShadow = true;
      bench.add(leg);
    }
  }

  // Upholstered bench mattress
  const mattress = new THREE.Mesh(
    new THREE.BoxGeometry(3.16, 0.16, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x7a4224, roughness: 0.92 }),
  );
  mattress.position.y = 0.48;
  mattress.castShadow = true;
  mattress.receiveShadow = true;
  bench.add(mattress);

  // Backrest frame + armrests
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.68, 0.1), walnutMat);
  backrest.position.set(0, 0.82, -0.44);
  backrest.castShadow = true;
  backrest.receiveShadow = true;
  bench.add(backrest);

  const backrestRail = new THREE.Mesh(new THREE.BoxGeometry(3.34, 0.09, 0.14), darkWoodMat);
  backrestRail.position.set(0, 1.18, -0.44);
  bench.add(backrestRail);

  for (const ax of [-1.58, 1.58]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.96), walnutMat);
    arm.position.set(ax, 0.56, 0);
    arm.castShadow = true;
    bench.add(arm);
  }

  // 5 plump embroidered tatreez cushions
  const cushionConfigs = [
    { x: -1.32, tex: textures.cushionB, rotZ: 0.16, rotY: 0.35 },
    { x: -0.72, tex: textures.cushionA, rotZ: 0.04, rotY: 0.06 },
    { x: 0.0, tex: textures.cushionC, rotZ: -0.02, rotY: 0.0 },
    { x: 0.72, tex: textures.cushionA, rotZ: -0.04, rotY: -0.06 },
    { x: 1.32, tex: textures.cushionB, rotZ: -0.16, rotY: -0.35 },
  ];
  for (const cfg of cushionConfigs) {
    const pillow = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 18, 14),
      new THREE.MeshStandardMaterial({ map: cfg.tex, roughness: 0.9 }),
    );
    pillow.scale.set(1.08, 1.0, 0.42);
    pillow.position.set(cfg.x, 0.76, -0.26);
    pillow.rotation.set(-0.22, cfg.rotY, cfg.rotZ);
    pillow.castShadow = true;
    pillow.receiveShadow = true;
    bench.add(pillow);
  }
  group.add(bench);

  // 5. Carved Walnut Coffee Table (centered at x = 0, z = 0.22, tabletop y = TABLE_TOP_Y)
  const table = new THREE.Group();
  table.position.set(0, 0, 0.22);

  const top = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.075, 0.96), walnutMat);
  top.position.y = TABLE_TOP_Y - 0.0375;
  top.castShadow = true;
  top.receiveShadow = true;
  table.add(top);

  // Brass inlay rim around tabletop
  const apron = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.11, 0.78), darkWoodMat);
  apron.position.y = TABLE_TOP_Y - 0.13;
  table.add(apron);

  const legProfile = [
    new THREE.Vector2(0.032, 0),
    new THREE.Vector2(0.048, 0.12),
    new THREE.Vector2(0.036, 0.28),
    new THREE.Vector2(0.056, 0.46),
    new THREE.Vector2(0.048, 0.54),
  ];
  const legGeo = new THREE.LatheGeometry(legProfile, 14);
  for (const lx of [-0.86, 0.86]) {
    for (const lz of [-0.33, 0.33]) {
      const leg = new THREE.Mesh(legGeo, walnutMat);
      leg.position.set(lx, 0, lz);
      leg.castShadow = true;
      table.add(leg);
    }
  }
  group.add(table);

  // Soft radial contact shadow under the table
  const tableShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.55, 1.45),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    }),
  );
  tableShadow.rotation.x = -Math.PI / 2;
  tableShadow.position.set(0, 0.032, 0.22);
  group.add(tableShadow);

  // 6. Brass Tea Tray & Sculpted Brass Teapot (center-back of table)
  const trayGroup = new THREE.Group();
  trayGroup.position.set(0, TABLE_TOP_Y, -0.04);
  const trayProfile = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.28, 0),
    new THREE.Vector2(0.32, 0.025),
    new THREE.Vector2(0.33, 0.032),
    new THREE.Vector2(0.3, 0.032),
    new THREE.Vector2(0.27, 0.01),
    new THREE.Vector2(0.001, 0.01),
  ];
  const tray = new THREE.Mesh(new THREE.LatheGeometry(trayProfile, 28), brassMat);
  tray.castShadow = true;
  tray.receiveShadow = true;
  trayGroup.add(tray);

  // Teapot
  const teapot = new THREE.Group();
  teapot.position.set(-0.04, 0.01, -0.02);
  const potProfile = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.09, 0),
    new THREE.Vector2(0.14, 0.07),
    new THREE.Vector2(0.125, 0.145),
    new THREE.Vector2(0.068, 0.19),
    new THREE.Vector2(0.082, 0.21),
    new THREE.Vector2(0.055, 0.24),
    new THREE.Vector2(0.015, 0.265),
    new THREE.Vector2(0.001, 0.275),
  ];
  const potBody = new THREE.Mesh(new THREE.LatheGeometry(potProfile, 24), brassMat);
  potBody.castShadow = true;
  teapot.add(potBody);

  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.11, 0.08, 0),
    new THREE.Vector3(0.17, 0.13, 0),
    new THREE.Vector3(0.21, 0.2, 0),
  ]);
  const spout = new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 12, 0.016, 8, false), brassMat);
  teapot.add(spout);

  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.09, 0.17, 0),
    new THREE.Vector3(-0.18, 0.15, 0),
    new THREE.Vector3(-0.17, 0.07, 0),
    new THREE.Vector3(-0.1, 0.05, 0),
  ]);
  const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 12, 0.012, 8, false), brassMat);
  teapot.add(handle);
  trayGroup.add(teapot);

  // Steam wisps rising from teapot spout
  createSteamCluster(
    trayGroup,
    textures.steamPuff,
    new THREE.Vector3(0.17, 0.24, -0.02),
    3,
    0.16,
    steamParticles,
  );

  // Fresh green mint sprigs on the tray
  const mintMat = new THREE.MeshStandardMaterial({ color: 0x3b8a3e, roughness: 0.65 });
  for (let i = 0; i < 5; i++) {
    const ml = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), mintMat);
    ml.scale.set(1.4, 0.35, 0.8);
    ml.position.set(0.13 + (i % 3) * 0.03, 0.022, 0.08 + Math.floor(i / 3) * 0.035);
    ml.rotation.y = i * 0.9;
    trayGroup.add(ml);
  }
  group.add(trayGroup);

  // 7. Two School Notebooks & Pen (right & left front corners of the table)
  const makeNotebook = (coverHex: number, x: number, z: number, rotY: number) => {
    const nb = new THREE.Group();
    nb.position.set(x, TABLE_TOP_Y, z);
    nb.rotation.y = rotY;
    const pages = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.026, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xf0e7d4, roughness: 0.9 }),
    );
    pages.position.y = 0.016;
    nb.add(pages);
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(0.315, 0.008, 0.232),
      new THREE.MeshStandardMaterial({ color: coverHex, roughness: 0.55 }),
    );
    cover.position.y = 0.032;
    cover.castShadow = true;
    nb.add(cover);
    const pen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.21, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.3 }),
    );
    pen.rotation.set(0, 0.35, Math.PI / 2);
    pen.position.set(0.01, 0.044, 0.02);
    nb.add(pen);
    group.add(nb);
  };
  makeNotebook(0x284366, 0.68, 0.34, -0.22);
  makeNotebook(0x6f2329, -0.68, 0.35, 0.18);

  // 8. Small plate of baklava sweets (left back of table)
  const sweetsGroup = new THREE.Group();
  sweetsGroup.position.set(-0.62, TABLE_TOP_Y, 0.0);
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.12, 0.02, 20),
    new THREE.MeshStandardMaterial({ color: 0xf3ead7, roughness: 0.28 }),
  );
  plate.position.y = 0.01;
  sweetsGroup.add(plate);
  const pastryMat = new THREE.MeshStandardMaterial({ color: 0xc98a38, roughness: 0.58 });
  const pistachioMat = new THREE.MeshStandardMaterial({ color: 0x628c3a, roughness: 0.72 });
  for (const [bx, bz, ry] of [
    [-0.045, 0.02, 0.3],
    [0.045, 0.025, -0.4],
    [0.0, -0.045, 0.8],
  ]) {
    const piece = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.036, 0.055), pastryMat);
    piece.position.set(bx, 0.038, bz);
    piece.rotation.y = ry;
    sweetsGroup.add(piece);
    const topNut = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), pistachioMat);
    topNut.scale.set(1.2, 0.4, 1.0);
    topNut.position.set(bx, 0.058, bz);
    sweetsGroup.add(topNut);
  }
  group.add(sweetsGroup);

  // 9. THE CLICKABLE 3D CRIMSON "زرّ الفضيحة" (SCANDAL BUZZER)
  const buzzerGroup = new THREE.Group();
  buzzerGroup.position.copy(BUZZER_WORLD_POS);

  const housingProfile = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.175, 0),
    new THREE.Vector2(0.165, 0.055),
    new THREE.Vector2(0.145, 0.068),
    new THREE.Vector2(0.001, 0.068),
  ];
  const housing = new THREE.Mesh(
    new THREE.LatheGeometry(housingProfile, 28),
    new THREE.MeshStandardMaterial({ color: 0x221b1b, roughness: 0.32, metalness: 0.72 }),
  );
  housing.castShadow = true;
  housing.receiveShadow = true;
  buzzerGroup.add(housing);

  const brassRing = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.009, 10, 28), brassMat);
  brassRing.rotation.x = Math.PI / 2;
  brassRing.position.y = 0.064;
  buzzerGroup.add(brassRing);

  const buzzerCapMat = new THREE.MeshPhysicalMaterial({
    color: 0xd91f2e,
    emissive: 0xa8101c,
    emissiveIntensity: 0.45,
    roughness: 0.16,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const capGeo = new THREE.SphereGeometry(0.132, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.48);
  const buzzerCap = new THREE.Mesh(capGeo, buzzerCapMat);
  buzzerCap.scale.set(1, 0.56, 1);
  buzzerCap.position.y = 0.052;
  buzzerCap.castShadow = true;
  buzzerGroup.add(buzzerCap);

  // Invisible simplified proxy for fast, generous click/hover raycasting
  const buzzerHitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.2, 12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  buzzerHitProxy.position.y = 0.09;
  buzzerGroup.add(buzzerHitProxy);

  const buzzerLight = new THREE.PointLight(0xff2638, 0.75, 2.8, 1.8);
  buzzerLight.position.set(0, 0.22, 0.05);
  buzzerGroup.add(buzzerLight);
  group.add(buzzerGroup);

  // 10. Proverb-Specific Animated Props (right-back of table: x = 0.58, z = -0.02)
  const propAnchor = new THREE.Vector3(0.58, TABLE_TOP_Y, -0.02);

  // Proverb 1: Tippable Nescafé mug + spilled coffee puddle
  const nescafeGroup = new THREE.Group();
  nescafeGroup.position.copy(propAnchor);
  const mug = new THREE.Group();
  mug.position.y = 0.0;
  const mugMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.24 });
  const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.13, 18), mugMat);
  mugBody.position.y = 0.065;
  mugBody.castShadow = true;
  mug.add(mugBody);
  const coffee = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, 0.01, 16),
    new THREE.MeshStandardMaterial({ color: 0x3b2010, roughness: 0.18 }),
  );
  coffee.position.y = 0.122;
  mug.add(coffee);
  const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 8, 16, Math.PI), mugMat);
  mugHandle.rotation.z = -Math.PI / 2;
  mugHandle.position.set(0.052, 0.068, 0);
  mug.add(mugHandle);
  nescafeGroup.add(mug);

  const puddle = new THREE.Mesh(
    new THREE.CircleGeometry(0.16, 20),
    new THREE.MeshStandardMaterial({
      color: 0x2f180b,
      roughness: 0.12,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(-0.08, 0.004, 0.08);
  puddle.scale.setScalar(0.001);
  nescafeGroup.add(puddle);
  nescafeGroup.visible = false;
  group.add(nescafeGroup);

  // Proverb 4: Copper Maqluba Pot
  const maqlubaProp = new THREE.Group();
  maqlubaProp.position.copy(propAnchor);
  const maqBody = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.17, 22), copperMat);
  maqBody.position.y = 0.085;
  maqBody.castShadow = true;
  maqlubaProp.add(maqBody);
  const maqLid = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.025, 22), brassMat);
  maqLid.position.y = 0.18;
  maqlubaProp.add(maqLid);
  const maqKnob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), darkWoodMat);
  maqKnob.position.y = 0.21;
  maqlubaProp.add(maqKnob);
  maqlubaProp.visible = false;
  group.add(maqlubaProp);

  // Proverb 5: Miniature Darbuka Drum
  const drumProp = new THREE.Group();
  drumProp.position.copy(propAnchor);
  const drumProfile = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.068, 0),
    new THREE.Vector2(0.048, 0.11),
    new THREE.Vector2(0.105, 0.2),
    new THREE.Vector2(0.112, 0.24),
    new THREE.Vector2(0.001, 0.24),
  ];
  const drumMesh = new THREE.Mesh(new THREE.LatheGeometry(drumProfile, 22), clayMat);
  drumMesh.castShadow = true;
  drumProp.add(drumMesh);
  const drumSkin = new THREE.Mesh(
    new THREE.CircleGeometry(0.106, 20),
    new THREE.MeshStandardMaterial({ color: 0xf4e8d2, roughness: 0.65 }),
  );
  drumSkin.rotation.x = -Math.PI / 2;
  drumSkin.position.y = 0.242;
  drumProp.add(drumSkin);
  drumProp.visible = false;
  group.add(drumProp);

  // Proverb 7: Ornate gold-edged marble notebook
  const mirrorNotebookProp = new THREE.Group();
  mirrorNotebookProp.position.copy(propAnchor);
  const goldCover = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.045, 0.2),
    new THREE.MeshPhysicalMaterial({ color: 0xf6f1e6, roughness: 0.15, clearcoat: 0.9 }),
  );
  goldCover.position.y = 0.0225;
  mirrorNotebookProp.add(goldCover);
  const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.014, 0.21), brassMat);
  goldTrim.position.y = 0.046;
  mirrorNotebookProp.add(goldTrim);
  mirrorNotebookProp.visible = false;
  group.add(mirrorNotebookProp);

  // Golden Q50 spinning brass star
  const goldenStarProp = new THREE.Group();
  goldenStarProp.position.set(propAnchor.x, propAnchor.y + 0.24, propAnchor.z);
  const starGeo = new THREE.OctahedronGeometry(0.12, 0);
  const starMesh = new THREE.Mesh(
    starGeo,
    new THREE.MeshStandardMaterial({
      color: 0xffd15c,
      emissive: 0xd99b26,
      emissiveIntensity: 0.65,
      metalness: 0.92,
      roughness: 0.16,
    }),
  );
  goldenStarProp.add(starMesh);
  goldenStarProp.visible = false;
  group.add(goldenStarProp);

  return {
    group,
    buzzerCap,
    buzzerCapMat,
    buzzerHitProxy,
    buzzerLight,
    lanternLight,
    lanternFlame,
    steamParticles,
    nescafeProp: { group: nescafeGroup, mug, puddle },
    maqlubaProp,
    drumProp,
    mirrorNotebookProp,
    goldenStarProp,
  };
}
