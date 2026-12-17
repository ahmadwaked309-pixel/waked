import * as THREE from 'three';
import type { Emotion, Speaker } from '../types/show.ts';
import { BENCH_SEAT_Y, createSteamCluster, type SteamParticle } from './buildRoom.ts';
import type { DiwanTextures } from './textures.ts';

export interface CharacterRig {
  speaker: Speaker;
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  mouth: THREE.Mesh;
  teaArm: THREE.Group;
  teaForearm: THREE.Group;
  gestureArm: THREE.Group;
  gestureForearm: THREE.Group;
  baseYaw: number;
  browBaseY: number;
}

export function buildTeaGlass(
  steamTex: THREE.Texture,
  isSoftwareGl: boolean,
  steamBucket: SteamParticle[],
  leafTint = 0x3f9642,
): THREE.Group {
  const g = new THREE.Group();

  // Small white porcelain saucer
  const saucerProfile = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.068, 0),
    new THREE.Vector2(0.095, 0.014),
    new THREE.Vector2(0.088, 0.018),
    new THREE.Vector2(0.06, 0.006),
    new THREE.Vector2(0.001, 0.006),
  ];
  const saucer = new THREE.Mesh(
    new THREE.LatheGeometry(saucerProfile, 18),
    new THREE.MeshStandardMaterial({ color: 0xf4ecdc, roughness: 0.25 }),
  );
  g.add(saucer);

  // Glowing amber Arabic tea liquid inside
  const teaMat = new THREE.MeshStandardMaterial({
    color: 0xb84909,
    emissive: 0x6e2500,
    emissiveIntensity: 0.45,
    roughness: 0.14,
  });
  const teaLiquid = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.042, 0.098, 16), teaMat);
  teaLiquid.position.y = 0.062;
  g.add(teaLiquid);

  // Fresh green sage / mint leaf peeking inside the amber tea
  const leaf = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 8, 8),
    new THREE.MeshStandardMaterial({ color: leafTint, roughness: 0.58 }),
  );
  leaf.scale.set(0.7, 1.8, 0.28);
  leaf.position.set(0.01, 0.088, 0.022);
  leaf.rotation.set(0.2, 0.3, -0.35);
  g.add(leaf);

  // Clear waisted glass cup (estekana)
  const glassProfile = [
    new THREE.Vector2(0.044, 0.008),
    new THREE.Vector2(0.052, 0.045),
    new THREE.Vector2(0.048, 0.082),
    new THREE.Vector2(0.06, 0.132),
  ];
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.06,
    metalness: 0.0,
    transmission: isSoftwareGl ? 0 : 0.72,
    thickness: 0.25,
    ior: 1.48,
    transparent: true,
    opacity: isSoftwareGl ? 0.34 : 0.88,
    depthWrite: false,
    clearcoat: 1.0,
    side: THREE.DoubleSide,
  });
  const glass = new THREE.Mesh(new THREE.LatheGeometry(glassProfile, 20), glassMat);
  glass.renderOrder = 5;
  g.add(glass);

  // Delicate C-shaped glass handle
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.006, 8, 14, Math.PI), glassMat);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.054, 0.072, 0);
  handle.renderOrder = 5;
  g.add(handle);

  // Rising steam wisps above the cup
  createSteamCluster(g, steamTex, new THREE.Vector3(0, 0.155, 0), 3, 0.12, steamBucket);
  return g;
}

function buildHand(skinMat: THREE.Material): THREE.Group {
  const h = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), skinMat);
  palm.scale.set(1.0, 0.78, 1.12);
  palm.castShadow = true;
  h.add(palm);

  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.032, 4, 8), skinMat);
  thumb.position.set(0.052, 0.008, 0.018);
  thumb.rotation.z = -0.7;
  h.add(thumb);
  return h;
}

function buildFaceFeatures(
  head: THREE.Group,
  skinMat: THREE.Material,
  browColor: number,
  mouthColor: number,
  eyeY = 0.04,
): {
  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  mouth: THREE.Mesh;
  browBaseY: number;
} {
  // Friendly rounded nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 12), skinMat);
  nose.scale.set(0.92, 0.85, 1.25);
  nose.position.set(0, -0.02, 0.255);
  head.add(nose);

  // Soft warm rosy cheeks
  const cheekMat = new THREE.MeshStandardMaterial({
    color: 0xd98a70,
    roughness: 0.75,
    transparent: true,
    opacity: 0.48,
  });
  for (const sx of [-0.125, 0.125]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), cheekMat);
    cheek.scale.set(1.2, 0.7, 0.4);
    cheek.position.set(sx, -0.038, 0.22);
    head.add(cheek);
  }

  // Eyes (sclera + iris + glossy specular catchlight + blinking eyelids)
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xfbf8f2, roughness: 0.2 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.15 });
  const catchMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const makeEye = (sx: number) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.04, 14, 12), scleraMat);
    sclera.scale.set(1, 0.92, 0.7);
    sclera.position.set(sx, eyeY, 0.226);
    head.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), irisMat);
    iris.position.set(sx, eyeY, 0.248);
    head.add(iris);

    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), catchMat);
    catchlight.position.set(sx + 0.008, eyeY + 0.01, 0.268);
    head.add(catchlight);

    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.043, 12, 10), skinMat);
    lid.scale.set(1.04, 0.05, 0.76);
    lid.position.set(sx, eyeY + 0.022, 0.23);
    head.add(lid);
    return lid;
  };
  const leftEyelid = makeEye(-0.088);
  const rightEyelid = makeEye(0.088);

  // Expressive eyebrows
  const browMat = new THREE.MeshStandardMaterial({ color: browColor, roughness: 0.85 });
  const browBaseY = eyeY + 0.072;
  const makeBrow = (sx: number) => {
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.058, 4, 8), browMat);
    b.rotation.z = Math.PI / 2 + (sx < 0 ? 0.08 : -0.08);
    b.position.set(sx, browBaseY, 0.24);
    head.add(b);
    return b;
  };
  const leftBrow = makeBrow(-0.09);
  const rightBrow = makeBrow(0.09);

  // Animated talking mouth
  const mouth = new THREE.Mesh(
    new THREE.SphereGeometry(0.048, 14, 10),
    new THREE.MeshStandardMaterial({ color: mouthColor, roughness: 0.45 }),
  );
  mouth.scale.set(1.35, 0.32, 0.42);
  mouth.position.set(0, -0.105, 0.228);
  head.add(mouth);

  return { leftEyelid, rightEyelid, leftBrow, rightBrow, mouth, browBaseY };
}

export function buildHajj(
  textures: DiwanTextures,
  isSoftwareGl: boolean,
  steamBucket: SteamParticle[],
): CharacterRig {
  const root = new THREE.Group();
  const baseYaw = -0.32; // Facing slightly left toward Hajjeh & camera
  root.position.set(0.76, BENCH_SEAT_Y, -0.92);
  root.rotation.y = baseYaw;

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xdfa67e, roughness: 0.62 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf0e6d2, roughness: 0.78 });
  const vestMat = new THREE.MeshStandardMaterial({ map: textures.vestWool, roughness: 0.88 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x3f362e, roughness: 0.88 });
  const kufMat = new THREE.MeshStandardMaterial({ map: textures.kufiyyeh, roughness: 0.82 });
  const iqalMat = new THREE.MeshStandardMaterial({ color: 0x161413, roughness: 0.52, metalness: 0.12 });
  const hairWhiteMat = new THREE.MeshStandardMaterial({ color: 0xeae5dc, roughness: 0.78 });
  const buttonMat = new THREE.MeshStandardMaterial({ color: 0x2c1d10, roughness: 0.45 });

  // Seated pelvis & thighs
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), pantsMat);
  pelvis.scale.set(1.18, 0.65, 1.0);
  pelvis.position.set(0, 0.12, 0.04);
  root.add(pelvis);

  for (const lx of [-0.14, 0.14]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 6, 12), pantsMat);
    thigh.rotation.x = Math.PI / 2;
    thigh.position.set(lx, 0.14, 0.28);
    root.add(thigh);
  }

  // Articulated torso pivot
  const torso = new THREE.Group();
  torso.position.set(0, 0.22, 0);
  root.add(torso);

  // Cream linen shirt core
  const shirtBody = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.31, 0.58, 22), shirtMat);
  shirtBody.position.y = 0.29;
  shirtBody.scale.set(1.08, 1, 0.84);
  shirtBody.castShadow = true;
  shirtBody.receiveShadow = true;
  torso.add(shirtBody);

  // Olive-brown wool vest wrapping torso
  const vestBody = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.325, 0.54, 22), vestMat);
  vestBody.position.set(0, 0.27, -0.008);
  vestBody.scale.set(1.09, 1, 0.84);
  vestBody.castShadow = true;
  torso.add(vestBody);

  // Cream V-neck triangle insert
  const vNeck = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.24, 3), shirtMat);
  vNeck.rotation.z = Math.PI;
  vNeck.scale.set(1.0, 1.0, 0.22);
  vNeck.position.set(0, 0.44, 0.252);
  torso.add(vNeck);

  // Vest buttons following vest taper
  const buttonSpecs: Array<[number, number]> = [
    [0.28, 0.268],
    [0.18, 0.275],
    [0.08, 0.282],
  ];
  for (const [by, bz] of buttonSpecs) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), buttonMat);
    btn.position.set(0, by, bz);
    torso.add(btn);
  }

  // Rounded shoulders
  for (const sx of [-0.28, 0.28]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 12), vestMat);
    sh.position.set(sx, 0.5, 0);
    torso.add(sh);
  }

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.14, 14), skinMat);
  neck.position.set(0, 0.61, 0.02);
  torso.add(neck);

  // Articulated Head Group
  const head = new THREE.Group();
  head.position.set(0, 0.84, 0.04);
  torso.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.255, 24, 20), skinMat);
  cranium.scale.set(0.98, 1.06, 0.98);
  cranium.castShadow = true;
  head.add(cranium);

  for (const ex of [-0.245, 0.245]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), skinMat);
    ear.scale.set(0.55, 0.95, 0.72);
    ear.position.set(ex, 0.0, 0.0);
    head.add(ear);
  }

  const face = buildFaceFeatures(head, skinMat, 0xeae5dc, 0x5c221d, 0.035);

  // Signature fluffy curved silver-white mustache
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.068, 0.248),
      new THREE.Vector3(side * 0.062, -0.062, 0.252),
      new THREE.Vector3(side * 0.118, -0.082, 0.23),
    ]);
    const stache = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.024, 8, false), hairWhiteMat);
    stache.castShadow = true;
    head.add(stache);
  }

  // Palestinian Checkered Kufiyyeh (crown + draped side/back flaps + double black iqal)
  const kufCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.285, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
    kufMat,
  );
  kufCrown.scale.set(1.02, 0.96, 1.04);
  kufCrown.position.set(0, 0.055, -0.01);
  kufCrown.rotation.x = -0.18;
  kufCrown.castShadow = true;
  head.add(kufCrown);

  // Draped back & side cloth panels
  const kufDrapeBack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.27, 0.36, 0.42, 20, 1, true, Math.PI * 0.36, Math.PI * 1.28),
    new THREE.MeshStandardMaterial({ map: textures.kufiyyeh, roughness: 0.84, side: THREE.DoubleSide }),
  );
  kufDrapeBack.position.set(0, -0.12, -0.03);
  kufDrapeBack.castShadow = true;
  head.add(kufDrapeBack);

  // Double-coil black braided Iqal
  for (const iy of [0.22, 0.265]) {
    const iqal = new THREE.Mesh(new THREE.TorusGeometry(0.232, 0.024, 10, 28), iqalMat);
    iqal.rotation.x = Math.PI / 2 - 0.16;
    iqal.position.set(0, iy, -0.018);
    iqal.castShadow = true;
    head.add(iqal);
  }

  // Right Arm (+X in local space = outer arm on viewer's right) -> HOLDS TEA CUP!
  const teaArm = new THREE.Group();
  teaArm.position.set(0.32, 0.48, 0.02);
  torso.add(teaArm);

  const upperSleeveR = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.24, 6, 12), shirtMat);
  upperSleeveR.position.set(0.04, -0.14, 0.08);
  upperSleeveR.rotation.set(-0.55, 0, 0.22);
  upperSleeveR.castShadow = true;
  teaArm.add(upperSleeveR);

  const teaForearm = new THREE.Group();
  teaForearm.position.set(0.08, -0.26, 0.18);
  teaArm.add(teaForearm);

  const foreSleeveR = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.22, 6, 12), shirtMat);
  foreSleeveR.position.set(-0.08, 0.04, 0.14);
  foreSleeveR.rotation.set(Math.PI / 2 - 0.25, 0, 0.42);
  foreSleeveR.castShadow = true;
  teaForearm.add(foreSleeveR);

  const handR = buildHand(skinMat);
  handR.position.set(-0.14, 0.07, 0.26);
  teaForearm.add(handR);

  const teaGlass = buildTeaGlass(textures.steamPuff, isSoftwareGl, steamBucket, 0x5c9652);
  teaGlass.position.set(-0.17, 0.09, 0.31);
  teaGlass.scale.setScalar(1.22);
  teaForearm.add(teaGlass);

  // Left Arm (-X in local space = inner arm closer to Hajjeh & Scandal Button!) -> GESTURE & SLAP BUTTON!
  const gestureArm = new THREE.Group();
  gestureArm.position.set(-0.32, 0.48, 0.02);
  torso.add(gestureArm);

  const upperSleeveL = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.24, 6, 12), shirtMat);
  upperSleeveL.position.set(-0.04, -0.14, 0.08);
  upperSleeveL.rotation.set(-0.5, 0, -0.22);
  upperSleeveL.castShadow = true;
  gestureArm.add(upperSleeveL);

  const gestureForearm = new THREE.Group();
  gestureForearm.position.set(-0.08, -0.26, 0.18);
  gestureArm.add(gestureForearm);

  const foreSleeveL = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.24, 6, 12), shirtMat);
  foreSleeveL.position.set(-0.04, 0.05, 0.14);
  foreSleeveL.rotation.set(Math.PI / 2 - 0.3, 0, 0.15);
  foreSleeveL.castShadow = true;
  gestureForearm.add(foreSleeveL);

  const handL = buildHand(skinMat);
  handL.position.set(-0.07, 0.09, 0.28);
  gestureForearm.add(handL);

  return {
    speaker: 'hajj',
    root,
    torso,
    head,
    ...face,
    teaArm,
    teaForearm,
    gestureArm,
    gestureForearm,
    baseYaw,
  };
}

export function buildHajjeh(
  textures: DiwanTextures,
  isSoftwareGl: boolean,
  steamBucket: SteamParticle[],
): CharacterRig {
  const root = new THREE.Group();
  const baseYaw = 0.32; // Facing slightly right toward Hajj & camera
  root.position.set(-0.76, BENCH_SEAT_Y, -0.92);
  root.rotation.y = baseYaw;

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b591, roughness: 0.6 });
  const thobeDarkMat = new THREE.MeshStandardMaterial({ color: 0x262120, roughness: 0.84 });
  const thobeFrontMat = new THREE.MeshStandardMaterial({ map: textures.thobeTatreez, roughness: 0.8 });
  const shashMat = new THREE.MeshStandardMaterial({
    map: textures.shashCloth,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe2b659, metalness: 0.92, roughness: 0.18 });
  const trimCrimsonMat = new THREE.MeshStandardMaterial({ color: 0xb5262e, roughness: 0.7 });

  // Seated draped thobe skirt
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.28, 20), thobeDarkMat);
  skirt.scale.set(1.12, 1, 1.25);
  skirt.position.set(0, 0.14, 0.16);
  root.add(skirt);

  // Articulated torso pivot
  const torso = new THREE.Group();
  torso.position.set(0, 0.22, 0);
  root.add(torso);

  const dressBody = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.31, 0.56, 22), thobeDarkMat);
  dressBody.position.y = 0.28;
  dressBody.scale.set(1.06, 1, 0.86);
  dressBody.castShadow = true;
  dressBody.receiveShadow = true;
  torso.add(dressBody);

  // Embroidered Palestinian tatreez chest panel (qabbeh) clear of tapered torso
  const qabbeh = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.42), thobeFrontMat);
  qabbeh.position.set(0, 0.31, 0.254);
  qabbeh.rotation.x = -0.095;
  torso.add(qabbeh);

  // Soft ivory shash wrap collar around shoulders
  const scarfWrap = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.068, 12, 24), shashMat);
  scarfWrap.rotation.x = Math.PI / 2 + 0.12;
  scarfWrap.position.set(0, 0.54, 0.02);
  scarfWrap.scale.set(1.15, 0.96, 1);
  scarfWrap.castShadow = true;
  torso.add(scarfWrap);

  // Articulated Head Group
  const head = new THREE.Group();
  head.position.set(0, 0.81, 0.04);
  torso.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.242, 24, 20), skinMat);
  cranium.scale.set(0.98, 1.04, 0.96);
  cranium.castShadow = true;
  head.add(cranium);

  const face = buildFaceFeatures(head, skinMat, 0x9b9188, 0x99343c, 0.032);

  // Thin round gold-rimmed glasses
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.14,
    roughness: 0.05,
    depthWrite: false,
  });
  for (const gx of [-0.088, 0.088]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.006, 8, 22), goldMat);
    rim.position.set(gx, 0.032, 0.258);
    head.add(rim);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.054, 18), lensMat);
    lens.position.set(gx, 0.032, 0.258);
    head.add(lens);
  }
  const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.06, 8), goldMat);
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, 0.038, 0.264);
  head.add(bridge);

  // Soft ivory-white woven Shash headscarf framing her face cleanly
  const hood = new THREE.Mesh(
    new THREE.SphereGeometry(0.278, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.72),
    shashMat,
  );
  hood.rotation.x = -0.92;
  hood.position.set(0, 0.035, -0.025);
  hood.castShadow = true;
  head.add(hood);

  // Front scarf rim arch framing the forehead & cheeks
  const scarfHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.232, 0.044, 10, 26, Math.PI * 1.48),
    shashMat,
  );
  scarfHalo.rotation.z = -Math.PI * 0.24;
  scarfHalo.position.set(0, 0.02, 0.095);
  scarfHalo.scale.set(1.02, 1.12, 0.92);
  scarfHalo.castShadow = true;
  head.add(scarfHalo);

  // Left Arm (-X in local space = outer arm on viewer's left) -> HOLDS TEA CUP!
  const teaArm = new THREE.Group();
  teaArm.position.set(-0.3, 0.46, 0.02);
  torso.add(teaArm);

  const upperL = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.22, 6, 12), thobeDarkMat);
  upperL.position.set(-0.04, -0.13, 0.08);
  upperL.rotation.set(-0.55, 0, -0.2);
  upperL.castShadow = true;
  teaArm.add(upperL);

  const teaForearm = new THREE.Group();
  teaForearm.position.set(-0.08, -0.24, 0.17);
  teaArm.add(teaForearm);

  const foreL = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.21, 6, 12), thobeDarkMat);
  foreL.position.set(0.08, 0.04, 0.13);
  foreL.rotation.set(Math.PI / 2 - 0.25, 0, -0.42);
  foreL.castShadow = true;
  teaForearm.add(foreL);

  const cuffL = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.036, 14), trimCrimsonMat);
  cuffL.position.set(0.12, 0.06, 0.21);
  cuffL.rotation.set(Math.PI / 2 - 0.25, 0, -0.42);
  teaForearm.add(cuffL);

  const handL = buildHand(skinMat);
  handL.position.set(0.14, 0.07, 0.26);
  teaForearm.add(handL);

  const teaGlass = buildTeaGlass(textures.steamPuff, isSoftwareGl, steamBucket, 0x3b9b47);
  teaGlass.position.set(0.17, 0.09, 0.31);
  teaGlass.scale.setScalar(1.22);
  teaForearm.add(teaGlass);

  // Right Arm (+X in local space = inner arm toward Hajj & viewer) -> EXPRESSIVE GESTURES!
  const gestureArm = new THREE.Group();
  gestureArm.position.set(0.3, 0.46, 0.02);
  torso.add(gestureArm);

  const upperR = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.22, 6, 12), thobeDarkMat);
  upperR.position.set(0.04, -0.13, 0.08);
  upperR.rotation.set(-0.5, 0, 0.2);
  upperR.castShadow = true;
  gestureArm.add(upperR);

  const gestureForearm = new THREE.Group();
  gestureForearm.position.set(0.08, -0.24, 0.17);
  gestureArm.add(gestureForearm);

  const foreR = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.22, 6, 12), thobeDarkMat);
  foreR.position.set(0.04, 0.05, 0.13);
  foreR.rotation.set(Math.PI / 2 - 0.3, 0, -0.15);
  foreR.castShadow = true;
  gestureForearm.add(foreR);

  const cuffR = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.036, 14), trimCrimsonMat);
  cuffR.position.set(0.06, 0.07, 0.22);
  cuffR.rotation.set(Math.PI / 2 - 0.3, 0, -0.15);
  gestureForearm.add(cuffR);

  const handR = buildHand(skinMat);
  handR.position.set(0.07, 0.09, 0.27);
  gestureForearm.add(handR);

  return {
    speaker: 'hajjeh',
    root,
    torso,
    head,
    ...face,
    teaArm,
    teaForearm,
    gestureArm,
    gestureForearm,
    baseYaw,
  };
}

export function updateCharacterRig(
  rig: CharacterRig,
  t: number,
  dt: number,
  opts: {
    isActive: boolean;
    isSpeaking: boolean;
    emotion: Emotion;
    isScandal: boolean;
    scandalPhase?: 'slap' | 'praise' | 'roast';
    isFinale: boolean;
    isTitle: boolean;
  },
): void {
  const { isActive, isSpeaking, emotion, isScandal, scandalPhase, isFinale, isTitle } = opts;
  const isHajj = rig.speaker === 'hajj';
  const sign = isHajj ? 1 : -1;
  const phase = isHajj ? 0 : 1.7;

  // Natural breathing + gentle comedic bob when speaking
  const breath = Math.sin(t * 1.9 + phase) * 0.012;
  const talkEnergy = isSpeaking ? 0.55 + 0.45 * Math.sin(t * 13.5 + phase) : 0;

  let torsoPitch = 0.03 + breath;
  let torsoYaw = 0;
  // baseYaw already angles each spouse slightly inward; negative for Hajj (+1) looks further left toward Hajjeh
  let headYaw = isTitle ? sign * 0.14 : isActive ? sign * 0.14 : -sign * 0.24;
  let headPitch = 0.02 + Math.sin(t * 1.1 + phase) * 0.03;
  let headRoll = 0;
  let browLift = 0;
  let browTilt = 0;
  let mouthScaleY = 0.28;
  let mouthScaleX = 1.32;

  // Tea arm & gesture arm target rotations
  let teaArmX = 0.0;
  let teaArmY = 0.0;
  let teaForeX = 0.0;
  let gestArmX = 0.0;
  let gestArmY = 0.0;
  let gestArmZ = 0.0;
  let gestForeX = 0.0;

  if (isSpeaking) {
    torsoPitch += 0.06 + Math.sin(t * 5.2 + phase) * 0.025;
    headPitch += Math.sin(t * 7.8 + phase) * 0.05;
    headYaw += Math.sin(t * 2.4 + phase) * 0.12;
    mouthScaleY = 0.28 + Math.abs(Math.sin(t * 14.5 + phase) * Math.cos(t * 6.3)) * 0.85;
    mouthScaleX = 1.2 + Math.sin(t * 11 + phase) * 0.18;

    // Animated storytelling hand gesture
    gestArmX = -0.35 + Math.sin(t * 5.6 + phase) * 0.22;
    gestArmY = sign * 0.15 + Math.cos(t * 3.8 + phase) * 0.16;
    gestForeX = -0.38 + Math.sin(t * 7.2 + phase) * 0.24;
    // Slight warm tea-cup emphasis
    teaArmX = -0.08 + Math.sin(t * 2.6 + phase) * 0.05;
  } else if (!isScandal && !isFinale && !isTitle) {
    // Cozy listening nod + periodic tea sip every ~9 seconds
    headPitch += Math.sin(t * 2.8 + phase) * 0.045;
    const sipCycle = (t + (isHajj ? 2.5 : 6.8)) % 9.5;
    if (sipCycle < 1.8) {
      const s = Math.sin((sipCycle / 1.8) * Math.PI);
      teaArmX = -0.38 * s;
      teaForeX = -0.45 * s;
      headPitch += 0.14 * s;
    }
  }

  // Emotion overrides
  if (isActive && !isScandal) {
    if (emotion === 'laugh') {
      torsoPitch -= 0.05 - Math.abs(Math.sin(t * 12)) * 0.05;
      headPitch -= 0.12 - Math.abs(Math.sin(t * 12)) * 0.07;
      mouthScaleY = Math.max(mouthScaleY, 0.72 + Math.sin(t * 14) * 0.22);
      mouthScaleX = 1.55;
      browLift = 0.022;
      browTilt = -0.18;
    } else if (emotion === 'shock') {
      torsoPitch -= 0.08;
      browLift = 0.036;
      mouthScaleY = 0.92;
      mouthScaleX = 0.88;
      gestArmX = -0.68;
      gestForeX = -0.65;
    } else if (emotion === 'stubborn') {
      headYaw = -sign * 0.22;
      headPitch = -0.08;
      browTilt = 0.28;
      browLift = -0.01;
      mouthScaleY = isSpeaking ? mouthScaleY * 0.7 : 0.18;
    } else if (emotion === 'confused') {
      headRoll = Math.sin(t * 2.5) * 0.16;
      browLift = 0.018;
      browTilt = isHajj ? 0.12 : -0.12;
      headPitch = Math.sin(t * 6.5) * 0.09;
    } else if (emotion === 'dramatic') {
      torsoPitch += 0.16;
      browTilt = 0.2;
      gestArmX = -0.5;
    } else if (emotion === 'happy') {
      browLift = 0.018;
      mouthScaleX = 1.48;
      teaArmX = -0.16;
    } else if (emotion === 'tired') {
      headPitch += 0.12;
      headRoll = sign * 0.08;
      browTilt = -0.16;
    } else if (emotion === 'praise') {
      browLift = 0.024;
      mouthScaleX = 1.56;
      teaArmX = -0.36;
      headPitch = -0.06 + Math.sin(t * 4.5) * 0.04;
    } else if (emotion === 'scold') {
      torsoPitch += 0.18;
      browTilt = 0.34;
      browLift = -0.008;
      gestArmX = -0.78;
      gestArmZ = sign * Math.sin(t * 10) * 0.22;
      gestForeX = -0.52;
    }
  }

  // Scandal Button poses: slap & spotter, warm Hajjeh praise, or hilarious Hajjeh scolding!
  if (isScandal) {
    if (scandalPhase === 'praise') {
      if (!isHajj) {
        // Hajjeh beams proudly and raises her steaming tea cup to toast the praised student!
        torsoPitch = 0.06;
        torsoYaw = -0.18;
        headYaw = -0.16;
        headPitch = -0.06 + Math.sin(t * 4.2) * 0.04;
        browLift = 0.028;
        browTilt = -0.14;
        mouthScaleX = 1.62;
        mouthScaleY = isSpeaking ? mouthScaleY : 0.68 + Math.sin(t * 10) * 0.12;
        teaArmX = -0.54 + Math.sin(t * 2.8) * 0.04;
        teaArmY = 0.24;
        teaForeX = -0.26;
        gestArmX = -0.88;
        gestArmZ = 0.28 + Math.sin(t * 6.5) * 0.2;
        gestForeX = -0.48;
      } else {
        // Hajj chuckles & applauds warmly
        torsoPitch = 0.02 + Math.abs(Math.sin(t * 9)) * 0.04;
        headYaw = 0.12;
        browLift = 0.02;
        mouthScaleX = 1.54;
        mouthScaleY = isSpeaking ? mouthScaleY : 0.62;
        teaArmX = -0.32;
        gestArmX = -0.58;
        gestForeX = -0.42 + Math.sin(t * 9) * 0.18;
      }
    } else if (scandalPhase === 'roast') {
      if (!isHajj) {
        // Hajjeh leans in with mock-strict brows and waves her lecturing hand at the classroom!
        torsoPitch = 0.24 + Math.sin(t * 7.5) * 0.035;
        torsoYaw = -0.22;
        headYaw = -0.14;
        headPitch = -0.06;
        headRoll = Math.sin(t * 6.2) * 0.1;
        browLift = -0.012;
        browTilt = 0.36;
        mouthScaleX = isSpeaking ? mouthScaleX * 1.1 : 1.18;
        mouthScaleY = isSpeaking ? mouthScaleY : 0.24;
        gestArmX = -0.86;
        gestArmY = -0.18;
        gestArmZ = Math.sin(t * 11) * 0.26;
        gestForeX = -0.62 + Math.sin(t * 9) * 0.18;
        teaArmX = -0.12;
      } else {
        // Hajj leans back cracking up at Hajjeh's roast!
        torsoPitch = -0.06 + Math.abs(Math.sin(t * 11)) * 0.06;
        headYaw = -0.12;
        headPitch = -0.12 + Math.abs(Math.sin(t * 11)) * 0.07;
        browLift = 0.024;
        browTilt = -0.18;
        mouthScaleX = 1.6;
        mouthScaleY = isSpeaking ? mouthScaleY : 0.78;
        teaArmX = -0.1;
        gestArmX = -0.42;
      }
    } else if (isHajj) {
      torsoPitch = 0.26;
      torsoYaw = -0.16;
      headYaw = 0.22;
      headPitch = -0.08;
      browLift = 0.02;
      browTilt = 0.22;
      mouthScaleX = 1.5;
      mouthScaleY = isSpeaking ? mouthScaleY : 0.48;
      // Left arm reaches far forward-left onto the center red button / pointing out!
      gestArmX = -0.58;
      gestArmY = -0.42;
      gestArmZ = 0.18;
      gestForeX = 0.34;
      // Carefully holds tea steady out to the side
      teaArmX = -0.06;
      teaArmY = 0.12;
    } else {
      torsoPitch = 0.08;
      torsoYaw = -0.1;
      headYaw = -0.2;
      headPitch = -0.04;
      browLift = 0.036;
      mouthScaleX = isSpeaking ? mouthScaleX : 0.92;
      mouthScaleY = isSpeaking ? mouthScaleY : 0.88;
      // Right hand raised near cheek in delighted gasp / scanning the class
      gestArmX = -0.82;
      gestArmY = -0.35;
      gestForeX = -0.78;
      teaArmX = -0.14;
    }
  }

  // Finale celebratory toast — both raise their steaming tea cups toward the camera!
  if (isFinale) {
    torsoPitch = 0.06;
    headYaw = -sign * 0.12;
    headPitch = -0.05 + Math.sin(t * 3 + phase) * 0.03;
    browLift = 0.022;
    mouthScaleX = 1.55;
    mouthScaleY = isSpeaking ? mouthScaleY : 0.56;
    teaArmX = -0.52 + Math.sin(t * 2.4 + phase) * 0.04;
    teaArmY = -sign * 0.25;
    teaForeX = -0.28;
    // Cheerful wave with free hand
    gestArmX = -0.95;
    gestArmZ = sign * (-0.35 + Math.sin(t * 6.5 + phase) * 0.25);
    gestForeX = -0.55;
  }

  // Organic periodic blinking
  const blinkCycle = (t + (isHajj ? 0.4 : 2.1)) % 4.3;
  const blink = blinkCycle < 0.13 ? Math.sin((blinkCycle / 0.13) * Math.PI) : 0;
  const lidScaleY = 0.05 + blink * 0.92;

  const damp = THREE.MathUtils.damp;
  const k = 7.5;
  const kf = 12;

  rig.torso.rotation.x = damp(rig.torso.rotation.x, torsoPitch, k, dt);
  rig.torso.rotation.y = damp(rig.torso.rotation.y, torsoYaw, k, dt);
  rig.torso.position.y = damp(rig.torso.position.y, 0.22 + breath + talkEnergy * 0.008, k, dt);

  rig.head.rotation.y = damp(rig.head.rotation.y, headYaw, k, dt);
  rig.head.rotation.x = damp(rig.head.rotation.x, headPitch, k, dt);
  rig.head.rotation.z = damp(rig.head.rotation.z, headRoll, k, dt);

  rig.leftEyelid.scale.y = lidScaleY;
  rig.rightEyelid.scale.y = lidScaleY;

  rig.leftBrow.position.y = damp(rig.leftBrow.position.y, rig.browBaseY + browLift, kf, dt);
  rig.rightBrow.position.y = damp(rig.rightBrow.position.y, rig.browBaseY + browLift, kf, dt);
  rig.leftBrow.rotation.z = damp(rig.leftBrow.rotation.z, Math.PI / 2 + 0.08 - browTilt, kf, dt);
  rig.rightBrow.rotation.z = damp(rig.rightBrow.rotation.z, Math.PI / 2 - 0.08 + browTilt, kf, dt);

  rig.mouth.scale.y = damp(rig.mouth.scale.y, mouthScaleY, 18, dt);
  rig.mouth.scale.x = damp(rig.mouth.scale.x, mouthScaleX, 14, dt);

  rig.teaArm.rotation.x = damp(rig.teaArm.rotation.x, teaArmX, k, dt);
  rig.teaArm.rotation.y = damp(rig.teaArm.rotation.y, teaArmY, k, dt);
  rig.teaForearm.rotation.x = damp(rig.teaForearm.rotation.x, teaForeX, k, dt);

  rig.gestureArm.rotation.x = damp(rig.gestureArm.rotation.x, gestArmX, k + 1.5, dt);
  rig.gestureArm.rotation.y = damp(rig.gestureArm.rotation.y, gestArmY, k + 1.5, dt);
  rig.gestureArm.rotation.z = damp(rig.gestureArm.rotation.z, gestArmZ, k + 1.5, dt);
  rig.gestureForearm.rotation.x = damp(rig.gestureForearm.rotation.x, gestForeX, k + 1.5, dt);
}
