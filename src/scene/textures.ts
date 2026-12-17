import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  options: { srgb?: boolean; repeatX?: number; repeatY?: number } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (options.repeatX || options.repeatY) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.anisotropy = Math.min(anisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random helper so textures never flicker across mounts
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface DiwanTextures {
  stoneColor: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  floorColor: THREE.CanvasTexture;
  woodColor: THREE.CanvasTexture;
  rugColor: THREE.CanvasTexture;
  cushionA: THREE.CanvasTexture;
  cushionB: THREE.CanvasTexture;
  cushionC: THREE.CanvasTexture;
  kufiyyeh: THREE.CanvasTexture;
  vestWool: THREE.CanvasTexture;
  thobeTatreez: THREE.CanvasTexture;
  shashCloth: THREE.CanvasTexture;
  windowView: THREE.CanvasTexture;
  tapestry: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  steamPuff: THREE.CanvasTexture;
  dispose: () => void;
}

function createLimestonePair(aniso: number): { color: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [cc, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rand = mulberry32(101);

  ctx.fillStyle = '#7e6344';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#383838';
  bctx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  const cols = 4;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset + 3;
      const y = r * rowH + 3;
      const w = colW - 6;
      const h = rowH - 6;

      const v = rand();
      const red = Math.round(174 + v * 28);
      const grn = Math.round(140 + v * 24);
      const blu = Math.round(98 + v * 18);
      ctx.fillStyle = `rgb(${red},${grn},${blu})`;
      ctx.fillRect(x, y, w, h);

      // Soft warm highlight on top edge of each cut block
      ctx.fillStyle = 'rgba(255,235,200,0.14)';
      ctx.fillRect(x, y, w, 5);
      ctx.fillStyle = 'rgba(65,42,20,0.18)';
      ctx.fillRect(x, y + h - 5, w, 5);

      const bv = Math.round(170 + v * 50);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    }
  }

  // Subtle organic mineral speckles
  for (let i = 0; i < 2400; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const alpha = 0.04 + rand() * 0.08;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,240,210,${alpha})` : `rgba(55,36,18,${alpha})`;
    ctx.fillRect(sx, sy, 2, 2);
  }

  return {
    color: finalizeTexture(cc, aniso, { srgb: true, repeatX: 3.2, repeatY: 1.5 }),
    bump: finalizeTexture(bc, aniso, { srgb: false, repeatX: 3.2, repeatY: 1.5 }),
  };
}

function createFloorTexture(aniso: number): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const rand = mulberry32(202);
  ctx.fillStyle = '#4e3c2c';
  ctx.fillRect(0, 0, size, size);

  const n = 4;
  const step = size / n;
  for (let r = 0; r < n; r++) {
    for (let k = 0; k < n; k++) {
      const v = rand();
      const rr = Math.round(132 + v * 22);
      const gg = Math.round(108 + v * 18);
      const bb = Math.round(80 + v * 14);
      ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
      ctx.fillRect(k * step + 3, r * step + 3, step - 6, step - 6);
    }
  }
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,235,205,0.04)' : 'rgba(30,20,10,0.05)';
    ctx.fillRect(rand() * size, rand() * size, 3, 2);
  }
  return finalizeTexture(c, aniso, { srgb: true, repeatX: 4, repeatY: 3.5 });
}

function createWalnutWood(aniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const rand = mulberry32(303);
  ctx.fillStyle = '#4c2e19';
  ctx.fillRect(0, 0, 512, 256);

  for (let y = 0; y < 256; y += 2) {
    const wave = Math.sin(y * 0.09) * 10 + (rand() - 0.5) * 6;
    const tone = Math.round(64 + wave);
    ctx.fillStyle = `rgb(${tone + 18}, ${Math.max(24, tone - 12)}, ${Math.max(12, tone - 30)})`;
    ctx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 28; i++) {
    ctx.strokeStyle = `rgba(28,14,6,${0.12 + rand() * 0.16})`;
    ctx.lineWidth = 1 + rand() * 2;
    ctx.beginPath();
    const baseY = rand() * 256;
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= 512; x += 32) {
      ctx.lineTo(x, baseY + Math.sin(x * 0.02 + i) * 6);
    }
    ctx.stroke();
  }
  return finalizeTexture(c, aniso, { srgb: true, repeatX: 1, repeatY: 1 });
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
  ctx.fill();
}

function createTatreezRug(aniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#6c1f24';
  ctx.fillRect(0, 0, 512, 512);

  // Outer borders
  ctx.strokeStyle = '#d49d46';
  ctx.lineWidth = 14;
  ctx.strokeRect(18, 18, 476, 476);

  ctx.strokeStyle = '#1f1c1a';
  ctx.lineWidth = 22;
  ctx.strokeRect(48, 48, 416, 416);

  ctx.strokeStyle = '#efe3cc';
  ctx.lineWidth = 4;
  ctx.strokeRect(72, 72, 368, 368);

  // Inner dark charcoal field
  ctx.fillStyle = '#241f1c';
  ctx.fillRect(92, 92, 328, 328);

  // Border geometric diamonds
  for (let i = 48; i <= 464; i += 32) {
    drawDiamond(ctx, i, 48, 8, 8, '#c9433d');
    drawDiamond(ctx, i, 464, 8, 8, '#c9433d');
    drawDiamond(ctx, 48, i, 8, 8, '#d49d46');
    drawDiamond(ctx, 464, i, 8, 8, '#d49d46');
  }

  // Central Palestinian eight-point medallion motif
  drawDiamond(ctx, 256, 256, 130, 130, '#8f2529');
  drawDiamond(ctx, 256, 256, 100, 100, '#d49d46');
  drawDiamond(ctx, 256, 256, 74, 74, '#241f1c');
  drawDiamond(ctx, 256, 256, 48, 48, '#c43b3b');
  drawDiamond(ctx, 256, 256, 24, 24, '#f2e6cf');

  // Corner motifs
  const corners = [
    [136, 136],
    [376, 136],
    [136, 376],
    [376, 376],
  ];
  for (const [cx, cy] of corners) {
    drawDiamond(ctx, cx, cy, 32, 32, '#4a5a36');
    drawDiamond(ctx, cx, cy, 16, 16, '#e2b25a');
  }

  return finalizeTexture(c, aniso, { srgb: true });
}

function createCushionTexture(
  aniso: number,
  bg: string,
  accentA: string,
  accentB: string,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = accentB;
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 220, 220);

  // Stepped cross-stitch star in center
  drawDiamond(ctx, 128, 128, 72, 72, accentA);
  drawDiamond(ctx, 128, 128, 52, 52, bg);
  drawDiamond(ctx, 128, 128, 36, 36, accentB);
  drawDiamond(ctx, 128, 128, 16, 16, '#f4e8d2');

  for (const [x, y] of [
    [52, 52],
    [204, 52],
    [52, 204],
    [204, 204],
  ]) {
    drawDiamond(ctx, x, y, 16, 16, accentA);
    drawDiamond(ctx, x, y, 7, 7, accentB);
  }
  return finalizeTexture(c, aniso, { srgb: true });
}

function createKufiyyehTexture(aniso: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#f2ede2';
  ctx.fillRect(0, 0, size, size);

  const cell = 16;
  ctx.fillStyle = '#181818';
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const even = ((x / cell) + (y / cell)) % 2 === 0;
      if (even) {
        drawDiamond(ctx, x + cell / 2, y + cell / 2, cell * 0.38, cell * 0.38, '#1b1a18');
      } else {
        ctx.fillRect(x + cell / 2 - 2, y + cell / 2 - 2, 4, 4);
      }
    }
  }
  // Subtle dark border stripe
  ctx.fillStyle = '#161513';
  ctx.fillRect(0, size - 20, size, 8);
  ctx.fillRect(0, size - 8, size, 3);
  return finalizeTexture(c, aniso, { srgb: true, repeatX: 2.2, repeatY: 2.2 });
}

function createVestWoolTexture(aniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const rand = mulberry32(404);
  ctx.fillStyle = '#434022';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const d = (rand() - 0.5) * 16;
      ctx.fillStyle = `rgb(${67 + d},${64 + d},${34 + d * 0.6})`;
      ctx.fillRect(x, y, 4, 4);
    }
  }
  return finalizeTexture(c, aniso, { srgb: true, repeatX: 2, repeatY: 2 });
}

function createThobeTatreezTexture(aniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#252120';
  ctx.fillRect(0, 0, 256, 256);

  // Fine vertical embroidered strips flanking the chest panel (qabbeh)
  ctx.fillStyle = '#a8222a';
  ctx.fillRect(88, 12, 80, 146);
  ctx.fillStyle = '#252120';
  ctx.fillRect(98, 22, 60, 126);

  // Gold & crimson cross-stitch diamonds on qabbeh
  for (let y = 40; y <= 130; y += 30) {
    drawDiamond(ctx, 128, y, 22, 14, '#c72c35');
    drawDiamond(ctx, 128, y, 12, 7, '#dfa944');
    drawDiamond(ctx, 128, y, 4, 3, '#f3e7d1');
  }
  // Vertical side vine stripes
  for (const sx of [72, 184]) {
    ctx.fillStyle = '#c72c35';
    ctx.fillRect(sx - 4, 10, 8, 236);
    for (let y = 20; y < 246; y += 20) {
      drawDiamond(ctx, sx, y, 5, 5, '#dfa944');
    }
  }
  // V-slit neckline
  ctx.fillStyle = '#dfa944';
  ctx.fillRect(123, 8, 10, 34);
  ctx.fillStyle = '#181414';
  ctx.fillRect(126, 8, 4, 30);

  return finalizeTexture(c, aniso, { srgb: true });
}

function createShashTexture(aniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#f3ead9';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(190,170,136,0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 6) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  return finalizeTexture(c, aniso, { srgb: true, repeatX: 2, repeatY: 2 });
}

function createWindowLandscape(aniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  const sky = ctx.createLinearGradient(0, 0, 0, 320);
  sky.addColorStop(0, '#5a739c');
  sky.addColorStop(0.42, '#c8946e');
  sky.addColorStop(0.78, '#f0bf78');
  sky.addColorStop(1, '#ffe5a8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 512);

  // Soft warm afternoon sun
  const sun = ctx.createRadialGradient(256, 235, 8, 256, 235, 110);
  sun.addColorStop(0, 'rgba(255,248,214,0.95)');
  sun.addColorStop(0.35, 'rgba(255,212,130,0.45)');
  sun.addColorStop(1, 'rgba(255,212,130,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 512, 420);

  // Distant Galilean hill ridges
  const hills = [
    { y: 295, amp: 26, color: '#9c7d6c' },
    { y: 345, amp: 22, color: '#786e4c' },
    { y: 405, amp: 18, color: '#4f5a33' },
  ];
  hills.forEach((h, idx) => {
    ctx.fillStyle = h.color;
    ctx.beginPath();
    ctx.moveTo(0, 512);
    for (let x = 0; x <= 512; x += 16) {
      ctx.lineTo(x, h.y + Math.sin(x * 0.011 + idx * 1.9) * h.amp);
    }
    ctx.lineTo(512, 512);
    ctx.closePath();
    ctx.fill();
  });

  // Small distant white limestone village houses on hillside
  const houses = [
    [180, 326, 22, 16],
    [206, 322, 18, 20],
    [232, 330, 24, 14],
    [268, 324, 20, 18],
    [304, 334, 18, 14],
  ];
  for (const [hx, hy, hw, hh] of houses) {
    ctx.fillStyle = '#efe2c8';
    ctx.fillRect(hx, hy, hw, hh);
    ctx.fillStyle = '#c58f65';
    ctx.fillRect(hx, hy, hw, 4);
  }

  // Olive tree clusters
  const rand = mulberry32(505);
  for (let i = 0; i < 24; i++) {
    const tx = rand() * 512;
    const ty = 380 + rand() * 110;
    const r = 14 + rand() * 18;
    ctx.fillStyle = i % 2 === 0 ? '#45542d' : '#5b6a3c';
    ctx.beginPath();
    ctx.arc(tx, ty, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, aniso, { srgb: true });
}

function createRadialSoftTexture(
  size: number,
  innerRgba: string,
  outerRgba: string,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, innerRgba);
  g.addColorStop(0.55, innerRgba.replace(/[\d.]+\)$/, '0.32)'));
  g.addColorStop(1, outerRgba);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createDiwanTextures(anisotropy: number): DiwanTextures {
  const stone = createLimestonePair(anisotropy);
  const textures: DiwanTextures = {
    stoneColor: stone.color,
    stoneBump: stone.bump,
    floorColor: createFloorTexture(anisotropy),
    woodColor: createWalnutWood(anisotropy),
    rugColor: createTatreezRug(anisotropy),
    cushionA: createCushionTexture(anisotropy, '#231f1e', '#b82931', '#dca543'),
    cushionB: createCushionTexture(anisotropy, '#7d1e24', '#e3b04b', '#231f1e'),
    cushionC: createCushionTexture(anisotropy, '#3d4628', '#c83a38', '#e8ba5f'),
    kufiyyeh: createKufiyyehTexture(anisotropy),
    vestWool: createVestWoolTexture(anisotropy),
    thobeTatreez: createThobeTatreezTexture(anisotropy),
    shashCloth: createShashTexture(anisotropy),
    windowView: createWindowLandscape(anisotropy),
    tapestry: createCushionTexture(anisotropy, '#2b1d1b', '#a82830', '#dfb055'),
    contactShadow: createRadialSoftTexture(128, 'rgba(10,6,3,0.65)', 'rgba(10,6,3,0)'),
    steamPuff: createRadialSoftTexture(128, 'rgba(255,248,236,0.58)', 'rgba(255,248,236,0)'),
    dispose() {
      this.stoneColor.dispose();
      this.stoneBump.dispose();
      this.floorColor.dispose();
      this.woodColor.dispose();
      this.rugColor.dispose();
      this.cushionA.dispose();
      this.cushionB.dispose();
      this.cushionC.dispose();
      this.kufiyyeh.dispose();
      this.vestWool.dispose();
      this.thobeTatreez.dispose();
      this.shashCloth.dispose();
      this.windowView.dispose();
      this.tapestry.dispose();
      this.contactShadow.dispose();
      this.steamPuff.dispose();
    },
  };
  return textures;
}
