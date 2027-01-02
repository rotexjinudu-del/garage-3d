import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

const IS_MOBILE = typeof window !== 'undefined' && (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (window.matchMedia('(hover: none) and (pointer: coarse)').matches && window.innerWidth <= 920));

const POLYHAVEN_PROPS = {
  toolChest: 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/metal_tool_chest/metal_tool_chest_1k.gltf',
  toolCart: 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/tool_cart/tool_cart_1k.gltf',
  toolbox: 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/metal_toolbox/metal_toolbox_1k.gltf',
  jerrycan: 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/plastic_jerrycan/plastic_jerrycan_1k.gltf',
  tyre: 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/old_tyre/old_tyre_1k.gltf',
  sprays: 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/spray_paint_bottles/spray_paint_bottles_1k.gltf',
  wrench: 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/combination_wrench/combination_wrench_1k.gltf',
  drillPress: 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/drill_press_01/drill_press_01_1k.gltf'
};

function makeRadialTexture(innerColor, outerColor, size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.03, size / 2, size / 2, size * 0.48);
  g.addColorStop(0, innerColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

// Crops empty black borders around a logo image so the artwork fills 100% of its slot
function cropDarkBorders(img, threshold = 22) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return img;
  const tmp = document.createElement('canvas');
  tmp.width = iw;
  tmp.height = ih;
  const tctx = tmp.getContext('2d', { willReadFrequently: true });
  tctx.drawImage(img, 0, 0);
  const { data } = tctx.getImageData(0, 0, iw, ih);

  let minX = iw;
  let minY = ih;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < ih; y += 2) {
    for (let x = 0; x < iw; x += 2) {
      const i = (y * iw + x) * 4;
      if (data[i + 3] > 20 && Math.max(data[i], data[i + 1], data[i + 2]) > threshold) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return tmp;

  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.045);
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(iw - 1, maxX + pad);
  maxY = Math.min(ih - 1, maxY + pad);

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  out.getContext('2d').drawImage(tmp, minX, minY, cw, ch, 0, 0, cw, ch);
  return out;
}

function createFloorTextures(maxAnisotropy) {
  const size = 512;

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dctx = diffCanvas.getContext('2d');

  dctx.fillStyle = '#1b1d24';
  dctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 5;
    const v = 22 + Math.floor(Math.random() * 20);
    dctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.16)`;
    dctx.fillRect(x, y, r, r);
  }

  dctx.strokeStyle = 'rgba(7, 8, 11, 0.78)';
  dctx.lineWidth = 3;
  dctx.strokeRect(1.5, 1.5, size - 3, size - 3);
  dctx.beginPath();
  dctx.moveTo(size / 2, 0);
  dctx.lineTo(size / 2, size);
  dctx.moveTo(0, size / 2);
  dctx.lineTo(size, size / 2);
  dctx.stroke();

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');
  rctx.fillStyle = 'rgb(110,110,110)';
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 6 + Math.random() * 22;
    const v = 74 + Math.floor(Math.random() * 88);
    rctx.fillStyle = `rgba(${v},${v},${v},0.16)`;
    rctx.beginPath();
    rctx.arc(x, y, rad, 0, Math.PI * 2);
    rctx.fill();
  }
  rctx.strokeStyle = 'rgb(225,225,225)';
  rctx.lineWidth = 4;
  rctx.strokeRect(2, 2, size - 4, size - 4);

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 5);
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(5, 5);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

function createWallTexture(maxAnisotropy) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#181a21';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 20 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.18)`;
    ctx.fillRect(x, y, 2 + Math.random() * 5, 2 + Math.random() * 3);
  }

  ctx.strokeStyle = 'rgba(7, 8, 11, 0.72)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, size - 3, size - 3);
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(9, 10, 14, 0.85)';
  [
    [64, 64], [size - 64, 64],
    [64, size / 2 - 64], [size - 64, size / 2 - 64],
    [64, size / 2 + 64], [size - 64, size / 2 + 64],
    [64, size - 64], [size - 64, size - 64]
  ].forEach(([px, py]) => {
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1.6);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createTireTreadTextures(maxAnisotropy) {
  const w = 512;
  const h = 256;
  const diffC = document.createElement('canvas');
  diffC.width = w;
  diffC.height = h;
  const dctx = diffC.getContext('2d');

  const bumpC = document.createElement('canvas');
  bumpC.width = w;
  bumpC.height = h;
  const bctx = bumpC.getContext('2d');

  // Deep vulcanized rubber base
  dctx.fillStyle = '#15161a';
  dctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(0, 0, w, h);

  // Subtle rubber micro-grain
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const v = 16 + Math.floor(Math.random() * 14);
    dctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    dctx.fillRect(x, y, 2, 2);
  }

  // 4 deep circumferential rain channels across the tread center (y = 58..198)
  const channels = [84, 114, 142, 172];
  channels.forEach((cy) => {
    dctx.fillStyle = '#07080a';
    dctx.fillRect(0, cy - 5, w, 10);
    bctx.fillStyle = '#121212';
    bctx.fillRect(0, cy - 5, w, 10);
  });

  // Directional motorsport shoulder & center sipes
  dctx.strokeStyle = '#08090c';
  dctx.lineWidth = 4;
  bctx.strokeStyle = '#181818';
  bctx.lineWidth = 5;
  for (let x = -32; x < w + 32; x += 22) {
    // Left shoulder chevrons
    dctx.beginPath();
    dctx.moveTo(x, 48);
    dctx.lineTo(x + 14, 82);
    dctx.stroke();
    bctx.beginPath();
    bctx.moveTo(x, 48);
    bctx.lineTo(x + 14, 82);
    bctx.stroke();

    // Right shoulder chevrons
    dctx.beginPath();
    dctx.moveTo(x, 208);
    dctx.lineTo(x + 14, 174);
    dctx.stroke();
    bctx.beginPath();
    bctx.moveTo(x, 208);
    bctx.lineTo(x + 14, 174);
    bctx.stroke();

    // Inner diagonal traction cuts
    dctx.beginPath();
    dctx.moveTo(x + 4, 88);
    dctx.lineTo(x + 14, 110);
    dctx.moveTo(x + 4, 168);
    dctx.lineTo(x + 14, 146);
    dctx.stroke();
    bctx.beginPath();
    bctx.moveTo(x + 4, 88);
    bctx.lineTo(x + 14, 110);
    bctx.moveTo(x + 4, 168);
    bctx.lineTo(x + 14, 146);
    bctx.stroke();
  }

  // Sidewall molding ribs + subtle motorsport sidewall lettering
  [22, 234].forEach((sy) => {
    dctx.fillStyle = '#1f2128';
    dctx.fillRect(0, sy - 3, w, 6);
    bctx.fillStyle = '#ffffff';
    bctx.fillRect(0, sy - 2, w, 4);
  });
  dctx.fillStyle = 'rgba(185, 192, 204, 0.42)';
  dctx.font = 'bold 11px monospace';
  dctx.fillText('MAHD SPORT CUP 2   •   325/30 ZR21   •   OUTSIDE', 34, 34);
  dctx.fillText('MAHD SPORT CUP 2   •   325/30 ZR21   •   OUTSIDE', 34, 228);

  const map = new THREE.CanvasTexture(diffC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.repeat.set(3, 1);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.repeat.set(3, 1);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

function createPegboardTexture(maxAnisotropy) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#161920';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#06070a';
  for (let y = 8; y < 128; y += 12) {
    for (let x = 8; x < 256; x += 12) {
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1.5);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createShopSignTexture(maxAnisotropy) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 320;
  const ctx = c.getContext('2d');

  const drawSignBase = () => {
    const bg = ctx.createLinearGradient(0, 0, 1024, 320);
    bg.addColorStop(0, '#0c0e13');
    bg.addColorStop(0.5, '#13161e');
    bg.addColorStop(1, '#0b0d12');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 320);

    for (let y = 0; y < 320; y += 3) {
      ctx.fillStyle = 'rgba(255,255,255,0.022)';
      ctx.fillRect(0, y, 1024, 1);
    }

    ctx.strokeStyle = '#383f4d';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 1008, 304);

    // Warm gold + emerald maHd accent bar
    const barGrad = ctx.createLinearGradient(0, 38, 0, 282);
    barGrad.addColorStop(0, '#e8c468');
    barGrad.addColorStop(1, '#38f2c8');
    ctx.fillStyle = barGrad;
    ctx.fillRect(36, 42, 16, 236);

    // Vertical divider between big maHd logo and Bay text
    ctx.fillStyle = 'rgba(232, 196, 104, 0.28)';
    ctx.fillRect(468, 56, 3, 208);

    ctx.fillStyle = '#f4f4f5';
    ctx.font = '800 58px system-ui, -apple-system, sans-serif';
    ctx.fillText('GARAGE 3D', 506, 134);

    ctx.fillStyle = '#38f2c8';
    ctx.font = '700 28px monospace';
    ctx.fillText('PRIVATE GARAGE', 508, 190);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '600 22px monospace';
    ctx.fillText('PERFORMANCE  •  PARTS  •  DIAGNOSTICS', 508, 240);

    // Corner hex bolts
    ctx.fillStyle = '#6b7280';
    [
      [26, 26], [998, 26], [26, 294], [998, 294]
    ].forEach(([rx, ry]) => {
      ctx.beginPath();
      ctx.arc(rx, ry, 7, 0, Math.PI * 2);
      ctx.fill();
    });
  };

  drawSignBase();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;

  const logoImg = new Image();
  logoImg.crossOrigin = 'anonymous';
  logoImg.onload = () => {
    const cropped = cropDarkBorders(logoImg, 22);
    drawSignBase();

    const maxW = 370;
    const maxH = 216;
    const ratio = Math.min(maxW / (cropped.width || 1), maxH / (cropped.height || 1));
    const dw = Math.round((cropped.width || 1) * ratio);
    const dh = Math.round((cropped.height || 1) * ratio);
    const dx = 76 + Math.round((maxW - dw) * 0.5);
    const dy = 52 + Math.round((maxH - dh) * 0.5);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(cropped, dx, dy, dw, dh);
    ctx.restore();
    tex.needsUpdate = true;
  };
  logoImg.src = '/mahd-logo.jpg';

  return tex;
}

function createDrumLabelTexture(maxAnisotropy) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#121318';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 74, 512, 18);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, 166, 512, 10);

  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('MAHD SYNTH 10W-60', 72, 134);
  ctx.fillStyle = '#9ca3af';
  ctx.font = '600 18px monospace';
  ctx.fillText('FULL SYNTHETIC RACING OIL  •  208L', 76, 160);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createObdScreenTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#070c14';
  ctx.fillRect(0, 0, 256, 192);

  ctx.fillStyle = '#0f1b2d';
  ctx.fillRect(0, 0, 256, 26);
  ctx.fillStyle = '#38f2c8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('MAHD OBD-II LIVE TELEMETRY', 14, 18);

  const metrics = [
    { label: 'OIL TEMP', val: '92°C', pct: 0.74, col: '#38f2c8' },
    { label: 'AFR RATIO', val: '12.8', pct: 0.82, col: '#38bdf8' },
    { label: 'BOOST', val: '1.45 BAR', pct: 0.68, col: '#e8c468' },
    { label: 'BATTERY', val: '14.2V', pct: 0.91, col: '#22c55e' }
  ];
  metrics.forEach((m, i) => {
    const y = 46 + i * 33;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px monospace';
    ctx.fillText(m.label, 14, y);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(m.val, 184, y);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(14, y + 6, 228, 7);
    ctx.fillStyle = m.col;
    ctx.fillRect(14, y + 6, Math.round(228 * m.pct), 7);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHazardTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c89b1e';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#14151a';
  for (let x = -64; x < 320; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 16, 0);
    ctx.lineTo(x - 16, 64);
    ctx.lineTo(x - 32, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function createFloorGrateTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d313a';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#07080a';
  for (let x = 8; x < 248; x += 14) {
    ctx.fillRect(x, 10, 7, 44);
  }
  ctx.strokeStyle = '#525866';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createOilStainTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  [
    [128, 128, 74, 0.56],
    [164, 114, 44, 0.44],
    [94, 148, 38, 0.36],
    [144, 166, 30, 0.32]
  ].forEach(([bx, by, br, op]) => {
    const g = ctx.createRadialGradient(bx, by, 4, bx, by, br);
    g.addColorStop(0, `rgba(6,7,10,${op})`);
    g.addColorStop(0.55, `rgba(14,16,22,${op * 0.55})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  });
  return new THREE.CanvasTexture(c);
}

function createTireMarkTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(5,6,8,0)');
  g.addColorStop(0.2, 'rgba(5,6,8,0.20)');
  g.addColorStop(0.8, 'rgba(5,6,8,0.20)');
  g.addColorStop(1, 'rgba(5,6,8,0)');
  ctx.fillStyle = g;
  ctx.fillRect(18, 0, 26, 256);
  ctx.fillRect(84, 0, 26, 256);
  return new THREE.CanvasTexture(c);
}

export function buildGarage(scene, renderer) {
  const group = new THREE.Group();
  scene.add(group);

  const W = 18;
  const D = 19;
  const H = 6.2;

  const maxAniso = Math.min(IS_MOBILE ? 2 : 4, renderer.capabilities.getMaxAnisotropy());
  const { map: floorMap, roughnessMap: floorRough } = createFloorTextures(maxAniso);
  const wallTex = createWallTexture(maxAniso);
  const { map: tireMap, bumpMap: tireBump } = createTireTreadTextures(maxAniso);

  // ---------- Core Shared PBR Materials ----------
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorMap,
    roughnessMap: floorRough,
    roughness: IS_MOBILE ? 0.26 : 0.34,
    metalness: IS_MOBILE ? 0.24 : 0.18,
    envMapIntensity: IS_MOBILE ? 1.3 : 0.95,
    transparent: !IS_MOBILE,
    opacity: IS_MOBILE ? 1.0 : 0.74,
    depthWrite: IS_MOBILE
  });

  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.82,
    metalness: 0.08,
    envMapIntensity: 0.5
  });

  const pillarMat = new THREE.MeshStandardMaterial({
    color: '#171920',
    roughness: 0.68,
    metalness: 0.18,
    envMapIntensity: 0.6
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: '#101217',
    roughness: 0.42,
    metalness: 0.72,
    envMapIntensity: 0.9
  });

  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: '#252932',
    roughness: 0.44,
    metalness: 0.70,
    envMapIntensity: 0.85
  });

  const brushedMetalMat = new THREE.MeshStandardMaterial({
    color: '#7a8190',
    roughness: 0.28,
    metalness: 0.88
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#d8dce6',
    roughness: 0.15,
    metalness: 0.96
  });

  const crimsonToolMat = new THREE.MeshStandardMaterial({
    color: '#a3192a',
    roughness: 0.28,
    metalness: 0.48,
    envMapIntensity: 0.85
  });

  const cobaltToolMat = new THREE.MeshStandardMaterial({
    color: '#1e4ea8',
    roughness: 0.36,
    metalness: 0.34
  });

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: '#91704c',
    roughness: 0.28,
    metalness: 0.86
  });

  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: '#d9a11e',
    roughness: 0.42,
    metalness: 0.18
  });

  const rubberMat = new THREE.MeshStandardMaterial({
    color: '#141519',
    roughness: 0.86,
    metalness: 0.04
  });

  const tireMat = new THREE.MeshStandardMaterial({
    map: tireMap,
    bumpMap: tireBump,
    bumpScale: 0.018,
    roughness: 0.82,
    metalness: 0.06,
    envMapIntensity: 0.45
  });

  const ragMat = new THREE.MeshStandardMaterial({
    color: '#7d2028',
    roughness: 0.95,
    metalness: 0.0
  });

  const paperMat = new THREE.MeshStandardMaterial({
    color: '#e5e7eb',
    roughness: 0.92,
    metalness: 0.0
  });

  const slatMat = new THREE.MeshStandardMaterial({
    color: '#25211e',
    roughness: 0.74,
    metalness: 0.08,
    envMapIntensity: 0.45
  });

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: '#0e1015',
    roughness: 0.92,
    metalness: 0.05
  });

  const frostedDoorGlassMat = new THREE.MeshStandardMaterial({
    color: '#202634',
    emissive: '#182235',
    emissiveIntensity: 0.65,
    roughness: 0.28,
    metalness: 0.18,
    envMapIntensity: 0.9
  });

  const ledCoolMat = new THREE.MeshBasicMaterial({ color: '#f3f7ff' });
  const ledWarmMat = new THREE.MeshBasicMaterial({ color: '#f4e8d4' });

  const bayLineMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.22,
    depthWrite: false
  });

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const addBox = (parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, shadow = false) => {
    const m = new THREE.Mesh(unitBoxGeo, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    if (shadow && !IS_MOBILE) m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // ---------- 1. Live Planar Reflection Floor + Epoxy Overlay + Dedicated Crisp Shadow Catcher ----------
  let reflector = null;
  if (!IS_MOBILE) {
    reflector = new Reflector(new THREE.PlaneGeometry(W, D), {
      clipBias: 0.003,
      textureWidth: 768,
      textureHeight: 768,
      color: 0x626a7c,
      multisample: 0
    });
    reflector.visible = false;
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.y = 0.0;
    group.add(reflector);
  }

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.004;
  floor.receiveShadow = true;
  group.add(floor);

  if (!IS_MOBILE) {
    const shadowCatcher = new THREE.Mesh(
      new THREE.PlaneGeometry(W, D),
      new THREE.ShadowMaterial({ opacity: 0.50, depthWrite: false })
    );
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.y = 0.006;
    shadowCatcher.receiveShadow = true;
    group.add(shadowCatcher);
  }

  // Bay markings, hazard corners, drain grate, tire tracks & oil smudges
  const bayW = 3.8;
  const bayD = 6.4;
  const lineT = 0.035;
  const addBayStrip = (w, d, x, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), bayLineMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.008, z);
    group.add(m);
  };
  addBayStrip(bayW, lineT, 0, bayD / 2);
  addBayStrip(bayW, lineT, 0, -bayD / 2);
  addBayStrip(lineT, bayD, bayW / 2, 0);
  addBayStrip(lineT, bayD, -bayW / 2, 0);

  const hazardMat = new THREE.MeshBasicMaterial({
    map: createHazardTexture(),
    transparent: true,
    opacity: 0.54,
    depthWrite: false
  });
  [
    [-bayW / 2 + 0.35, bayD / 2],
    [bayW / 2 - 0.35, bayD / 2],
    [-bayW / 2 + 0.35, -bayD / 2],
    [bayW / 2 - 0.35, -bayD / 2]
  ].forEach(([hx, hz]) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.09), hazardMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(hx, 0.009, hz);
    group.add(strip);
  });

  const drain = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 0.24),
    new THREE.MeshStandardMaterial({
      map: createFloorGrateTexture(),
      roughness: 0.42,
      metalness: 0.80
    })
  );
  drain.rotation.x = -Math.PI / 2;
  drain.position.set(0, 0.009, 3.72);
  drain.receiveShadow = true;
  group.add(drain);

  const trackMat = new THREE.MeshBasicMaterial({
    map: createTireMarkTexture(),
    transparent: true,
    opacity: 0.48,
    depthWrite: false
  });
  [-0.84, 0.84].forEach((tx) => {
    const track = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 5.4), trackMat);
    track.rotation.x = -Math.PI / 2;
    track.position.set(tx, 0.007, 5.4);
    group.add(track);
  });

  const oilStainMat = new THREE.MeshStandardMaterial({
    map: createOilStainTexture(),
    transparent: true,
    opacity: 0.72,
    roughness: 0.06,
    metalness: 0.42,
    depthWrite: false
  });
  [
    [3.35, 1.55, 0.95, 0.4],
    [7.25, -7.8, 1.15, 1.7],
    [3.15, -1.75, 0.75, 2.4]
  ].forEach(([ox, oz, sz, rot]) => {
    const stain = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), oilStainMat);
    stain.rotation.x = -Math.PI / 2;
    stain.rotation.z = rot;
    stain.position.set(ox, 0.009, oz);
    group.add(stain);
  });

  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.15, 5.75),
    new THREE.MeshBasicMaterial({
      map: makeRadialTexture(IS_MOBILE ? 'rgba(0,0,0,0.82)' : 'rgba(0,0,0,0.62)', 'rgba(0,0,0,0)'),
      transparent: true,
      depthWrite: false
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.011;
  group.add(contactShadow);

  // ---------- 2. Walls, Ceiling & Structural Pillars ----------
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), wallMat);
  leftWall.position.set(-W / 2, H / 2, 0);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), wallMat);
  rightWall.position.set(W / 2, H / 2, 0);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.receiveShadow = true;
  group.add(rightWall);

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat);
  backWall.position.set(0, H / 2, -D / 2);
  backWall.receiveShadow = true;
  group.add(backWall);

  const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat);
  frontWall.position.set(0, H / 2, D / 2);
  frontWall.rotation.y = Math.PI;
  group.add(frontWall);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilingMat);
  ceiling.position.set(0, H, 0);
  ceiling.rotation.x = Math.PI / 2;
  group.add(ceiling);

  addBox(group, 0.08, 0.22, D, darkSteelMat, -W / 2 + 0.04, 0.11, 0);
  addBox(group, 0.08, 0.22, D, darkSteelMat, W / 2 - 0.04, 0.11, 0);
  addBox(group, W, 0.22, 0.08, darkSteelMat, 0, 0.11, -D / 2 + 0.04);

  [-6.2, -2.1, 2.1, 6.2].forEach((pz) => {
    [-1, 1].forEach((side) => {
      addBox(group, 0.46, H, 0.52, pillarMat, side * (W / 2 - 0.23), H / 2, pz);
      addBox(group, 0.025, H - 1.4, 0.05, ledWarmMat, side * (W / 2 - 0.47), H / 2 + 0.1, pz);
    });
  });

  [-1, 1].forEach((side) => {
    addBox(group, 0.04, 0.045, D - 1.2, ledCoolMat, side * (W / 2 - 0.05), H - 0.42, 0);
  });

  // ---------- 3. Front Sectional Glass & Aluminum Garage Door (+Z) ----------
  const doorW = 7.4;
  const doorH = 3.8;
  const doorZ = D / 2 - 0.08;

  addBox(group, doorW + 0.36, 0.22, 0.26, darkSteelMat, 0, doorH + 0.11, doorZ);
  [-1, 1].forEach((side) => {
    addBox(group, 0.18, doorH + 0.22, 0.26, darkSteelMat, side * (doorW / 2 + 0.09), (doorH + 0.22) / 2, doorZ);
    addBox(group, 0.07, H - 0.7, 0.08, brushedMetalMat, side * (doorW / 2 + 0.24), (H - 0.7) / 2, doorZ - 0.14);
  });

  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(doorW, doorH), frostedDoorGlassMat);
  doorGlass.position.set(0, doorH / 2, doorZ + 0.02);
  doorGlass.rotation.y = Math.PI;
  group.add(doorGlass);

  for (let r = 0; r <= 4; r++) {
    addBox(group, doorW, 0.11, 0.1, darkSteelMat, 0, (r / 4) * doorH, doorZ - 0.02);
  }
  for (let c = 1; c < 4; c++) {
    addBox(group, 0.09, doorH, 0.1, darkSteelMat, -doorW / 2 + (c / 4) * doorW, doorH / 2, doorZ - 0.02);
  }

  // ---------- 4. Rear Feature Wall, PACKED Mechanic Workbench & Full Tool Pegboard (-Z) ----------
  const backZ = -D / 2;
  const slatSpan = 7.8;
  for (let i = 0; i < 34; i++) {
    const x = -slatSpan / 2 + (i / 33) * slatSpan;
    addBox(group, 0.09, H - 1.35, 0.08, slatMat, x, 1.05 + (H - 1.35) / 2, backZ + 0.06);
  }
  addBox(group, slatSpan + 0.4, 0.055, 0.06, ledWarmMat, 0, H - 0.34, backZ + 0.12);

  // Matte-black steel workbench with brushed stainless top
  const benchW = 5.6;
  const benchH = 0.92;
  const benchD = 0.76;
  const benchTopY = benchH + 0.055;
  const benchZ = backZ + benchD / 2 + 0.05;
  addBox(group, benchW, benchH, benchD, darkSteelMat, 0, benchH / 2, benchZ, 0, 0, 0, true);
  addBox(group, benchW + 0.08, 0.055, benchD + 0.06, brushedMetalMat, 0, benchH + 0.028, benchZ + 0.01);

  for (let d = 0; d < 4; d++) {
    const dx = -benchW / 2 + 0.7 + d * (benchW / 4);
    [0.24, 0.48, 0.72].forEach((dy) => {
      addBox(group, 0.58, 0.026, 0.03, chromeMat, dx, dy, backZ + benchD + 0.08);
    });
  }

  // Backlit Steel Pegboard above Workbench
  const pegW = 5.3;
  const pegH = 1.18;
  const pegY = 1.68;
  const pegZ = backZ + 0.14;
  const pegboardMat = new THREE.MeshStandardMaterial({
    map: createPegboardTexture(maxAniso),
    roughness: 0.55,
    metalness: 0.62
  });
  addBox(group, pegW + 0.08, pegH + 0.08, 0.04, darkSteelMat, 0, pegY, pegZ - 0.01);
  addBox(group, pegW, pegH, 0.025, pegboardMat, 0, pegY, pegZ + 0.015);
  addBox(group, pegW + 0.08, 0.04, 0.24, darkSteelMat, 0, pegY + pegH / 2 + 0.04, pegZ + 0.11);
  addBox(group, pegW - 0.2, 0.02, 0.03, ledWarmMat, 0, pegY + pegH / 2 + 0.012, pegZ + 0.16);

  // --- PACKED PEGBOARD TOOLS (Wrenches, Screwdrivers, Ratchets, Pliers, Hammers, Hacksaw, Belts) ---
  const toolZ = pegZ + 0.055;
  // 12 graduated chrome combination wrenches (left section)
  for (let i = 0; i < 12; i++) {
    const wx = -2.42 + i * 0.125;
    const len = 0.18 + i * 0.024;
    addBox(group, 0.020, len, 0.009, chromeMat, wx, pegY + 0.24 - len * 0.34, toolZ);
    const boxEnd = new THREE.Mesh(new THREE.TorusGeometry(0.018 + i * 0.0014, 0.006, 6, 10), chromeMat);
    boxEnd.position.set(wx, pegY + 0.24 + len * 0.17, toolZ);
    group.add(boxEnd);
    const openEnd = new THREE.Mesh(new THREE.TorusGeometry(0.017 + i * 0.0012, 0.006, 6, 10, Math.PI * 1.4), chromeMat);
    openEnd.position.set(wx, pegY + 0.24 - len * 0.84, toolZ);
    openEnd.rotation.z = Math.PI * 0.8;
    group.add(openEnd);
  }
  // 8 Color-coded Screwdrivers (crimson & cobalt grips + chrome shafts)
  for (let i = 0; i < 8; i++) {
    const sx = -0.80 + i * 0.105;
    const hMat = i % 2 === 0 ? crimsonToolMat : cobaltToolMat;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.11, 8), hMat);
    handle.position.set(sx, pegY + 0.28, toolZ);
    group.add(handle);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.18 + (i % 3) * 0.03, 6), chromeMat);
    shaft.position.set(sx, pegY + 0.12, toolZ);
    group.add(shaft);
  }
  // 3 Ratchets + Breaker Bar + Torque Wrench (center-right)
  [
    { y: pegY + 0.30, len: 0.68, grip: rubberMat },
    { y: pegY + 0.14, len: 0.50, grip: crimsonToolMat },
    { y: pegY - 0.01, len: 0.38, grip: cobaltToolMat },
    { y: pegY - 0.15, len: 0.28, grip: crimsonToolMat }
  ].forEach((r) => {
    addBox(group, r.len, 0.024, 0.022, chromeMat, 0.56 - (0.68 - r.len) * 0.5, r.y, toolZ);
    addBox(group, 0.14, 0.034, 0.030, r.grip, 0.24, r.y, toolZ);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.026, 10), chromeMat);
    head.rotation.x = Math.PI / 2;
    head.position.set(0.56 - (0.68 - r.len) * 0.5 + r.len * 0.5, r.y, toolZ);
    group.add(head);
  });
  // 3 Pliers / Cutters hanging vertically
  for (let i = 0; i < 3; i++) {
    const px = 1.18 + i * 0.16;
    const pMat = i === 1 ? hazardYellowMat : crimsonToolMat;
    addBox(group, 0.016, 0.16, 0.012, pMat, px - 0.024, pegY + 0.04, toolZ, 0, 0, -0.16);
    addBox(group, 0.016, 0.16, 0.012, pMat, px + 0.024, pegY + 0.04, toolZ, 0, 0, 0.16);
    addBox(group, 0.032, 0.09, 0.014, gunmetalMat, px, pegY + 0.16, toolZ);
  }
  // Dead-blow Mallet, Ball-peen Hammer & Hacksaw
  addBox(group, 0.026, 0.34, 0.022, slatMat, 1.72, pegY + 0.08, toolZ);
  addBox(group, 0.15, 0.078, 0.072, rubberMat, 1.72, pegY + 0.25, toolZ);
  addBox(group, 0.024, 0.30, 0.020, slatMat, 1.98, pegY + 0.08, toolZ);
  addBox(group, 0.11, 0.046, 0.042, gunmetalMat, 1.98, pegY + 0.23, toolZ);
  // Hacksaw frame + blade
  addBox(group, 0.38, 0.016, 0.012, cobaltToolMat, 1.88, pegY - 0.22, toolZ);
  addBox(group, 0.016, 0.11, 0.012, cobaltToolMat, 1.70, pegY - 0.27, toolZ);
  addBox(group, 0.016, 0.11, 0.012, cobaltToolMat, 2.06, pegY - 0.27, toolZ);
  addBox(group, 0.36, 0.012, 0.005, chromeMat, 1.88, pegY - 0.32, toolZ);
  // Hanging timing belt + spare pulley
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.015, 6, 18), rubberMat);
  belt.scale.set(0.68, 1.38, 1);
  belt.position.set(2.36, pegY + 0.08, toolZ);
  group.add(belt);

  // --- PACKED WORKBENCH SURFACE PROPS (Left-to-Right across all 5.6m) ---
  // 1. Cast-iron Bench Vise bolted to front-left corner
  const viseG = new THREE.Group();
  viseG.position.set(-2.38, benchTopY, benchZ + 0.20);
  addBox(viseG, 0.24, 0.04, 0.28, cobaltToolMat, 0, 0.02, 0);
  addBox(viseG, 0.18, 0.17, 0.11, cobaltToolMat, 0, 0.12, -0.06);
  addBox(viseG, 0.18, 0.17, 0.09, cobaltToolMat, 0, 0.12, 0.09);
  addBox(viseG, 0.19, 0.04, 0.022, brushedMetalMat, 0, 0.19, -0.01);
  addBox(viseG, 0.19, 0.04, 0.022, brushedMetalMat, 0, 0.19, 0.05);
  const viseBar = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.28, 8), chromeMat);
  viseBar.rotation.z = Math.PI / 2;
  viseBar.position.set(0, 0.09, 0.17);
  viseG.add(viseBar);
  group.add(viseG);

  // 2. Instanced 28-piece Chrome Socket Set Rails (1 draw call!)
  addBox(group, 0.64, 0.022, 0.24, crimsonToolMat, -1.78, benchTopY + 0.011, benchZ + 0.08);
  const sockGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.052, 10);
  const sockInst = new THREE.InstancedMesh(sockGeo, chromeMat, 28);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 28; i++) {
    const row = i < 14 ? 0 : 1;
    const col = i % 14;
    const sc = 0.62 + (col / 13) * 0.65;
    dummy.position.set(
      -2.05 + col * 0.042,
      benchTopY + 0.022 + 0.026 * (row === 0 ? 1.25 : 0.85),
      benchZ + (row === 0 ? 0.02 : 0.13)
    );
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sc, row === 0 ? 1.25 : 0.85, sc);
    dummy.updateMatrix();
    sockInst.setMatrixAt(i, dummy.matrix);
  }
  sockInst.instanceMatrix.needsUpdate = true;
  group.add(sockInst);

  // 3. Drilled Brake Rotor + Crimson 6-Piston Caliper on Shop Rag
  const brakeG = new THREE.Group();
  brakeG.position.set(-0.98, benchTopY, benchZ + 0.04);
  addBox(brakeG, 0.48, 0.008, 0.40, ragMat, 0, 0.004, 0, 0, 0.10, 0);
  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.028, 24), chromeMat);
  rotor.position.set(-0.04, 0.022, 0);
  brakeG.add(rotor);
  const rotorHat = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.102, 0.054, 18), gunmetalMat);
  rotorHat.position.set(-0.04, 0.034, 0);
  brakeG.add(rotorHat);
  const caliper = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.044, 8, 12, Math.PI * 0.48), crimsonToolMat);
  caliper.rotation.x = Math.PI / 2;
  caliper.rotation.z = -0.35;
  caliper.position.set(-0.04, 0.036, 0);
  brakeG.add(caliper);
  group.add(brakeG);

  // 4. Spare Twin-Scroll Turbocharger + Intake Filter Cone
  const turboG = new THREE.Group();
  turboG.position.set(-0.14, benchTopY, benchZ - 0.04);
  turboG.rotation.y = -0.28;
  const compHousing = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.048, 10, 18), chromeMat);
  compHousing.position.set(-0.06, 0.14, 0);
  turboG.add(compHousing);
  const turboCore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.13, 12), gunmetalMat);
  turboCore.rotation.z = Math.PI / 2;
  turboCore.position.set(0.01, 0.14, 0);
  turboG.add(turboCore);
  const exhHousing = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.040, 10, 14), bronzeMat);
  exhHousing.position.set(0.08, 0.14, 0);
  turboG.add(exhHousing);
  const intakeCone = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.062, 0.12, 12), crimsonToolMat);
  intakeCone.rotation.z = Math.PI / 2;
  intakeCone.position.set(-0.155, 0.14, 0);
  turboG.add(intakeCone);
  addBox(turboG, 0.18, 0.032, 0.15, darkSteelMat, 0.01, 0.016, 0);
  group.add(turboG);

  // 5. Cordless Impact Gun + Battery Dock + Digital Multimeter + Shop Paper Towels
  const impBench = new THREE.Group();
  impBench.position.set(0.46, benchTopY + 0.042, benchZ + 0.12);
  impBench.rotation.y = 0.55;
  impBench.rotation.z = Math.PI / 2;
  addBox(impBench, 0.065, 0.15, 0.068, crimsonToolMat, 0, 0.10, 0);
  addBox(impBench, 0.046, 0.14, 0.046, rubberMat, 0, 0.02, -0.055, 0.3, 0, 0);
  addBox(impBench, 0.072, 0.055, 0.105, darkSteelMat, 0, -0.06, -0.075);
  const impAnvil = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.075, 10), chromeMat);
  impAnvil.position.set(0, 0.20, 0);
  impBench.add(impAnvil);
  group.add(impBench);

  // Digital Multimeter (yellow protective holster + glowing cyan readout)
  const mmG = new THREE.Group();
  mmG.position.set(0.88, benchTopY, benchZ + 0.14);
  mmG.rotation.y = -0.32;
  addBox(mmG, 0.11, 0.036, 0.19, hazardYellowMat, 0, 0.018, 0);
  addBox(mmG, 0.085, 0.01, 0.055, new THREE.MeshBasicMaterial({ color: '#38f2c8' }), 0, 0.035, -0.045);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.014, 12), darkSteelMat);
  dial.position.set(0, 0.038, 0.022);
  mmG.add(dial);
  group.add(mmG);

  // Oil Filter + Magnetic Parts Tray + Shop Paper Towel Roll
  const filterBench = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.125, 14), cobaltToolMat);
  filterBench.position.set(1.18, benchTopY + 0.062, benchZ - 0.12);
  group.add(filterBench);
  const magTray = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.028, 16), chromeMat);
  magTray.position.set(1.18, benchTopY + 0.014, benchZ + 0.14);
  group.add(magTray);
  const towelRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.26, 16), paperMat);
  towelRoll.position.set(2.44, benchTopY + 0.13, benchZ - 0.10);
  group.add(towelRoll);

  // Benchtop Motor Oil Bottles (10W-60 gold & synthetic black)
  [
    { x: -1.42, z: benchZ - 0.16, col: '#d97706', rot: 0.18 },
    { x: -1.24, z: benchZ - 0.18, col: '#18181b', rot: -0.14 },
    { x: 0.86, z: benchZ - 0.16, col: '#b91c1c', rot: 0.22 }
  ].forEach((b) => {
    const bMat = new THREE.MeshStandardMaterial({ color: b.col, roughness: 0.34, metalness: 0.10 });
    addBox(group, 0.13, 0.24, 0.085, bMat, b.x, benchTopY + 0.12, b.z, 0, b.rot, 0);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.032, 8), darkSteelMat);
    cap.position.set(b.x + 0.025, benchTopY + 0.255, b.z);
    group.add(cap);
  });

  // Wall-mounted Brushed Metal Shop Plaque (Big Auto-Cropped maHd Logo)
  const signMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.85, 0.89, 0.04),
    new THREE.MeshStandardMaterial({
      map: createShopSignTexture(maxAniso),
      roughness: 0.34,
      metalness: 0.58
    })
  );
  signMesh.position.set(-5.65, 2.72, backZ + 0.06);
  group.add(signMesh);

  // ---------- 5. Realistic Sculpted Motorsport Tyres & Forged Multi-Spoke Wheels ----------
  // Realistic flat-tread curved-shoulder supercar tyre profile (0.68m diameter, 0.30m wide)
  const tyreHalfW = 0.152;
  const tyreOuterR = 0.342;
  const tyreRimR = 0.238;
  const tyreProfile = [
    new THREE.Vector2(tyreRimR, -tyreHalfW * 0.86),
    new THREE.Vector2(tyreRimR + 0.018, -tyreHalfW * 0.96),
    new THREE.Vector2(tyreOuterR - 0.032, -tyreHalfW),
    new THREE.Vector2(tyreOuterR - 0.008, -tyreHalfW * 0.90),
    new THREE.Vector2(tyreOuterR, -tyreHalfW * 0.68),
    new THREE.Vector2(tyreOuterR, tyreHalfW * 0.68),
    new THREE.Vector2(tyreOuterR - 0.008, tyreHalfW * 0.90),
    new THREE.Vector2(tyreOuterR - 0.032, tyreHalfW),
    new THREE.Vector2(tyreRimR + 0.018, tyreHalfW * 0.96),
    new THREE.Vector2(tyreRimR, tyreHalfW * 0.86)
  ];
  const sharedTyreGeo = new THREE.LatheGeometry(tyreProfile, IS_MOBILE ? 24 : 36);
  const sharedBarrelGeo = new THREE.CylinderGeometry(tyreRimR + 0.004, tyreRimR + 0.004, tyreHalfW * 1.72, IS_MOBILE ? 20 : 28, 1, true);
  const sharedRimLipGeo = new THREE.TorusGeometry(tyreRimR, 0.012, 8, IS_MOBILE ? 20 : 28);
  const sharedHubGeo = new THREE.CylinderGeometry(0.056, 0.062, 0.09, 14);
  const sharedRotorGeo = new THREE.CylinderGeometry(0.185, 0.185, 0.022, 20);
  const sharedNutGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.035, 6);
  const sharedSpokeGeo = new THREE.BoxGeometry(0.018, 0.022, tyreRimR - 0.045);

  function createRealisticTyre(rimMat = null) {
    const g = new THREE.Group();
    const carcass = new THREE.Mesh(sharedTyreGeo, tireMat);
    carcass.castShadow = !IS_MOBILE;
    carcass.receiveShadow = true;
    g.add(carcass);

    if (rimMat) {
      const barrel = new THREE.Mesh(sharedBarrelGeo, darkSteelMat);
      g.add(barrel);

      [tyreHalfW * 0.82, -tyreHalfW * 0.82].forEach((ly) => {
        const lip = new THREE.Mesh(sharedRimLipGeo, rimMat);
        lip.rotation.x = Math.PI / 2;
        lip.position.y = ly;
        g.add(lip);
      });

      const hub = new THREE.Mesh(sharedHubGeo, rimMat);
      hub.position.y = 0.04;
      g.add(hub);

      // Center-lock anodized nut
      const nut = new THREE.Mesh(sharedNutGeo, crimsonToolMat);
      nut.position.y = 0.095;
      g.add(nut);

      // Subtle inner brake disc shadow
      const disc = new THREE.Mesh(sharedRotorGeo, brushedMetalMat);
      disc.position.y = -0.025;
      g.add(disc);

      // 5 twin-Y concave forged spokes
      for (let i = 0; i < 5; i++) {
        const baseA = (i / 5) * Math.PI * 2;
        [-0.14, 0.14].forEach((off) => {
          const a = baseA + off;
          const spoke = new THREE.Mesh(sharedSpokeGeo, rimMat);
          const midR = (tyreRimR + 0.045) * 0.5;
          spoke.position.set(Math.sin(a) * midR, 0.068, Math.cos(a) * midR);
          spoke.rotation.y = a;
          spoke.rotation.x = -0.14; // Concave forged profile
          g.add(spoke);
        });
      }
    }
    return g;
  }

  const leftX = -W / 2;
  const rightX = W / 2;

  // Left Wall Heavy-Duty Steel Tire Rack (holding 5 upright wide motorsport tyres!)
  const tireRackG = new THREE.Group();
  tireRackG.position.set(leftX + 0.44, 1.56, -4.15);
  addBox(tireRackG, 0.68, 0.048, 2.38, darkSteelMat, 0, 0, 0);
  addBox(tireRackG, 0.055, 0.055, 2.38, crimsonToolMat, 0.30, 0.022, 0);
  [-1.14, 1.14].forEach((bz) => {
    addBox(tireRackG, 0.72, 0.58, 0.055, darkSteelMat, -0.02, -0.28, bz);
  });
  for (let i = 0; i < 5; i++) {
    const t = createRealisticTyre(i === 0 || i === 4 ? bronzeMat : i === 2 ? chromeMat : null);
    // Lathe axis is Y -> rotate X by 90° so tyre stands upright facing along Z
    t.rotation.x = Math.PI / 2;
    t.position.set(0.04, tyreOuterR + 0.02, -0.78 + i * 0.39);
    tireRackG.add(t);
  }
  group.add(tireRackG);

  // Left Floor Tire Stack (3 wide stacked tyres + 1 leaning upright with forged bronze wheel)
  for (let i = 0; i < 3; i++) {
    const t = createRealisticTyre(i === 2 ? bronzeMat : null);
    t.position.set(leftX + 0.86, tyreHalfW + i * (tyreHalfW * 2.01), -4.55);
    t.rotation.y = i * 0.55;
    group.add(t);
  }
  const leanLeft = createRealisticTyre(chromeMat);
  leanLeft.position.set(leftX + 0.76, tyreOuterR, -3.45);
  leanLeft.rotation.set(0, 0.28, Math.PI / 2 - 0.14);
  group.add(leanLeft);

  // Right Bay Tire Stack (3 wide stacked tyres + 1 leaning upright forged wheel — visible in Hero & Side!)
  for (let i = 0; i < 3; i++) {
    const t = createRealisticTyre(i === 2 ? chromeMat : null);
    t.position.set(rightX - 0.86, tyreHalfW + i * (tyreHalfW * 2.01), 0.75);
    t.rotation.y = i * 0.65;
    group.add(t);
  }
  const leanRight = createRealisticTyre(gunmetalMat);
  leanRight.position.set(rightX - 0.82, tyreOuterR, 1.72);
  leanRight.rotation.set(0, -0.35, -Math.PI / 2 + 0.14);
  group.add(leanRight);

  // Front-Left Door Flank Tire Stack (visible in Rear camera view!)
  for (let i = 0; i < 2; i++) {
    const t = createRealisticTyre(i === 1 ? bronzeMat : null);
    t.position.set(-5.85, tyreHalfW + i * (tyreHalfW * 2.01), D / 2 - 0.85);
    t.rotation.y = i * 0.4;
    group.add(t);
  }

  // ---------- 6. Industrial Oil Rack, 55-Gal Drum, OBD Cart, Floor Jack & Catch Pan ----------
  const rackG = new THREE.Group();
  const rackW = 2.48;
  const rackH = 2.24;
  const rackD = 0.58;
  const rackX = 5.35;
  const rackZ = backZ + 0.44;
  rackG.position.set(rackX, 0, rackZ);

  [
    [-rackW / 2, -rackD / 2], [rackW / 2, -rackD / 2],
    [-rackW / 2, rackD / 2], [rackW / 2, rackD / 2]
  ].forEach(([ux, uz]) => {
    addBox(rackG, 0.05, rackH, 0.05, darkSteelMat, ux, rackH / 2, uz);
  });

  [0.22, 0.84, 1.46, 2.04].forEach((sy) => {
    addBox(rackG, rackW, 0.04, rackD, gunmetalMat, 0, sy, 0);
    addBox(rackG, rackW + 0.02, 0.055, 0.025, crimsonToolMat, 0, sy, rackD / 2 + 0.005);
  });
  group.add(rackG);

  // 55-Gallon Matte-Black Racing Oil Drum + Chrome Rotary Pump
  const drumG = new THREE.Group();
  drumG.position.set(7.62, 0, backZ + 0.82);
  const drumMat = new THREE.MeshStandardMaterial({
    map: createDrumLabelTexture(maxAniso),
    roughness: 0.42,
    metalness: 0.55
  });
  const drumCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.90, 24), drumMat);
  drumCyl.position.y = 0.45;
  drumCyl.rotation.y = -0.65;
  drumCyl.receiveShadow = true;
  drumG.add(drumCyl);
  [0.04, 0.31, 0.59, 0.87].forEach((ry) => {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.304, 0.014, 8, 24), darkSteelMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = ry;
    drumG.add(rib);
  });
  const pumpPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.52, 10), chromeMat);
  pumpPipe.position.set(0.08, 1.15, 0.06);
  drumG.add(pumpPipe);
  const pumpBody = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.07, 14), crimsonToolMat);
  pumpBody.rotation.z = Math.PI / 2;
  pumpBody.position.set(0.08, 1.38, 0.06);
  drumG.add(pumpBody);
  const pumpSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 10), chromeMat);
  pumpSpout.rotation.x = Math.PI / 2;
  pumpSpout.position.set(0.08, 1.35, 0.19);
  drumG.add(pumpSpout);
  group.add(drumG);

  // Glowing OBD-II Diagnostic Cart
  const obdG = new THREE.Group();
  obdG.position.set(leftX + 1.18, 0, 3.65);
  obdG.rotation.y = 1.05;
  addBox(obdG, 0.50, 0.04, 0.46, darkSteelMat, 0, 0.08, 0);
  addBox(obdG, 0.055, 1.06, 0.055, gunmetalMat, 0, 0.62, -0.08);
  addBox(obdG, 0.46, 0.03, 0.32, darkSteelMat, 0, 0.96, 0.02);
  addBox(obdG, 0.48, 0.34, 0.04, darkSteelMat, 0, 1.24, -0.04, -0.22, 0, 0);
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.28),
    new THREE.MeshBasicMaterial({ map: createObdScreenTexture() })
  );
  screenMesh.position.set(0, 1.24, -0.015);
  screenMesh.rotation.x = -0.22;
  obdG.add(screenMesh);
  group.add(obdG);

  // Low-profile Hydraulic Floor Jack & Oil Drain Catch Pan
  const jackG = new THREE.Group();
  jackG.position.set(3.28, 0, -1.65);
  jackG.rotation.y = -0.78;
  [-0.14, 0.14].forEach((jx) => addBox(jackG, 0.032, 0.11, 0.68, crimsonToolMat, jx, 0.085, 0));
  addBox(jackG, 0.28, 0.06, 0.44, darkSteelMat, 0, 0.065, -0.06);
  addBox(jackG, 0.12, 0.055, 0.46, gunmetalMat, 0, 0.135, 0.04, -0.12, 0, 0);
  const saddle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.03, 14), rubberMat);
  saddle.position.set(0, 0.175, 0.24);
  jackG.add(saddle);
  const fRoller = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.28, 14), brushedMetalMat);
  fRoller.rotation.z = Math.PI / 2;
  fRoller.position.set(0, 0.042, 0.29);
  jackG.add(fRoller);
  const jHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.08, 10), chromeMat);
  jHandle.position.set(0, 0.56, -0.62);
  jHandle.rotation.x = 0.62;
  jackG.add(jHandle);
  group.add(jackG);

  const panG = new THREE.Group();
  panG.position.set(3.32, 0, 1.68);
  const panRim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.11, 20), darkSteelMat);
  panRim.position.y = 0.055;
  panG.add(panRim);
  const oilPool = new THREE.Mesh(
    new THREE.CircleGeometry(0.24, 18),
    new THREE.MeshStandardMaterial({ color: '#090705', roughness: 0.05, metalness: 0.48 })
  );
  oilPool.rotation.x = -Math.PI / 2;
  oilPool.position.y = 0.112;
  panG.add(oilPool);
  group.add(panG);

  // ---------- 7. Real Scanned CC0 Poly Haven Garage Tools & Props (Async Streaming) ----------
  const propLoader = new GLTFLoader();
  propLoader.setCrossOrigin('anonymous');

  let onPropDone = null;
  function loadAndPlaceProp(url, placements, targetDim = null, scaleByMaxDim = false) {
    const slugM = url.match(/\/1k\/([^/]+)\//);
    const slug = slugM ? slugM[1] : null;
    const fallbackHex = /tyre/i.test(url) ? '#181a1f' : /jerrycan|toolbox/i.test(url) ? '#7f1d1d' : '#2a2f3a';

    const runLoad = (gltfUrl, incMap) => {
      const manager = new THREE.LoadingManager();
      if (incMap) {
        manager.setURLModifier((reqUrl) => {
          const clean = decodeURIComponent(reqUrl).split('?')[0];
          for (const [rel, meta] of Object.entries(incMap)) {
            if (meta?.url && (clean.endsWith(rel) || clean.endsWith('/' + rel.split('/').pop()))) {
              return meta.url;
            }
          }
          return reqUrl;
        });
      }
      const gl = new GLTFLoader(manager);
      gl.setCrossOrigin('anonymous');
      gl.load(
        gltfUrl,
        (gltf) => {
          const src = gltf.scene;
          src.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(src);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const refDim = scaleByMaxDim ? Math.max(size.x, size.y, size.z) : size.y;
          const scale = targetDim && refDim > 0.001 ? targetDim / refDim : 1.0;
          const norm = new THREE.Group();
          src.scale.setScalar(scale);
          src.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
          norm.add(src);
          norm.traverse((obj) => {
            if (!obj.isMesh) return;
            obj.castShadow = !IS_MOBILE;
            obj.receiveShadow = true;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((mat) => {
              if (!mat) return;
              mat.envMapIntensity = 1.05;
              if (!mat.map && mat.color && mat.color.r > 0.85 && mat.color.g > 0.85 && mat.color.b > 0.85) {
                mat.color.set(fallbackHex);
                mat.roughness = Math.max(mat.roughness || 0.5, 0.55);
              }
              ['map', 'normalMap', 'roughnessMap', 'metalnessMap'].forEach((k) => {
                if (mat[k] && mat[k].anisotropy > maxAniso) mat[k].anisotropy = maxAniso;
              });
            });
          });
          placements.forEach((p, idx) => {
            const inst = idx === 0 ? norm : norm.clone(true);
            inst.position.set(p.x, p.y ?? 0, p.z);
            inst.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0);
            if (p.s) inst.scale.setScalar(p.s);
            group.add(inst);
          });
          if (onPropDone) onPropDone();
        },
        undefined,
        (err) => console.warn(`Garage prop skipped (${gltfUrl}):`, err?.message || err)
      );
    };

    if (!slug) { runLoad(url, null); return; }
    fetch(`https://api.polyhaven.com/files/${slug}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const entry = data?.gltf?.['1k']?.gltf;
        runLoad(entry?.url || url, entry?.include || null);
      })
      .catch(() => runLoad(url, null));
  }

  let propsStarted = false;
  function loadProps(cb) {
    if (IS_MOBILE || propsStarted) return;
    propsStarted = true;
    onPropDone = cb || null;
    setTimeout(() => {
  loadAndPlaceProp(POLYHAVEN_PROPS.toolChest, [
    { x: -4.85, y: 0, z: backZ + 0.56, ry: 0.04 }
  ], 1.18);

  loadAndPlaceProp(POLYHAVEN_PROPS.toolCart, [
    { x: leftX + 1.18, y: 0, z: -0.65, ry: 1.32 },
    { x: rightX - 1.22, y: 0, z: -3.95, ry: -1.25 }
  ], 0.96);

  loadAndPlaceProp(POLYHAVEN_PROPS.drillPress, [
    { x: -7.15, y: 0, z: backZ + 0.82, ry: 0.42 }
  ], 1.62);

  loadAndPlaceProp(POLYHAVEN_PROPS.toolbox, [
    { x: 1.85, y: benchTopY, z: benchZ + 0.04, ry: -0.22 },
    { x: 3.72, y: 0, z: -2.25, ry: -0.58 }
  ], 0.28);

  loadAndPlaceProp(POLYHAVEN_PROPS.jerrycan, [
    { x: rackX - 0.72, y: 0.24, z: rackZ + 0.02, ry: 0.14 },
    { x: rackX - 0.28, y: 0.24, z: rackZ - 0.02, ry: -0.18 },
    { x: rackX + 0.35, y: 1.48, z: rackZ + 0.01, ry: 0.08, s: 0.84 },
    { x: 6.95, y: 0, z: backZ + 1.15, ry: -0.45 },
    { x: rightX - 0.78, y: 0, z: 3.85, ry: -1.35 },
    { x: 3.78, y: 0, z: 1.92, ry: -0.82, s: 0.85 }
  ], 0.42);

  // Scanned weathered tyres at true 0.68m diameter flanking the bays
  loadAndPlaceProp(POLYHAVEN_PROPS.tyre, [
    { x: rightX - 1.55, y: 0, z: -5.65, ry: 0.45 },
    { x: leftX + 1.45, y: 0, z: -5.45, ry: -0.35 }
  ], 0.68, true);

  loadAndPlaceProp(POLYHAVEN_PROPS.sprays, [
    { x: -0.55, y: benchTopY, z: benchZ - 0.18, ry: 0.15 },
    { x: rackX - 0.55, y: 0.86, z: rackZ + 0.02, ry: 0.05 },
    { x: rackX + 0.42, y: 0.86, z: rackZ - 0.02, ry: -0.35 },
    { x: rackX - 0.45, y: 1.48, z: rackZ + 0.03, ry: 0.4 }
  ], 0.24);

  loadAndPlaceProp(POLYHAVEN_PROPS.wrench, [
    { x: -0.52, y: benchTopY + 0.005, z: benchZ + 0.20, ry: 0.35, s: 1.25 },
    { x: 0.16, y: benchTopY + 0.005, z: benchZ + 0.22, ry: -0.42, s: 1.35 }
  ], null);

    }, 150);
  }
  // ---------- 8. maHd Brand Alias: Bioluminescent Mushrooms & Drifting Fireflies ----------
  const mushroomCapProfile = [
    new THREE.Vector2(0.0, 0.095),
    new THREE.Vector2(0.032, 0.092),
    new THREE.Vector2(0.068, 0.072),
    new THREE.Vector2(0.092, 0.036),
    new THREE.Vector2(0.098, 0.008),
    new THREE.Vector2(0.086, 0.0),
    new THREE.Vector2(0.022, 0.014)
  ];
  const sharedCapGeo = new THREE.LatheGeometry(mushroomCapProfile, IS_MOBILE ? 10 : 14);
  const sharedStemGeo = new THREE.CylinderGeometry(0.012, 0.020, 0.13, 8);
  const sharedGlowDiscGeo = new THREE.CircleGeometry(0.082, 12);

  const mushStemMat = new THREE.MeshStandardMaterial({
    color: '#c9d6d0',
    emissive: '#14423a',
    emissiveIntensity: 0.45,
    roughness: 0.72
  });

  const cyanCapMat = new THREE.MeshStandardMaterial({
    color: '#13242b',
    emissive: '#26e8be',
    emissiveIntensity: 1.35,
    roughness: 0.36
  });
  const cyanGillMat = new THREE.MeshBasicMaterial({ color: '#6effdf', side: THREE.DoubleSide });

  const amberCapMat = new THREE.MeshStandardMaterial({
    color: '#2b1b12',
    emissive: '#e8b339',
    emissiveIntensity: 1.25,
    roughness: 0.38
  });
  const amberGillMat = new THREE.MeshBasicMaterial({ color: '#ffd97d', side: THREE.DoubleSide });

  const cyanGlowTex = makeRadialTexture('rgba(56, 242, 200, 0.34)', 'rgba(56, 242, 200, 0)', 128);
  const amberGlowTex = makeRadialTexture('rgba(232, 196, 104, 0.32)', 'rgba(232, 196, 104, 0)', 128);
  const mushroomMats = [cyanCapMat, amberCapMat];

  function addMushroomCluster(cx, cz, scale = 1.0, rotY = 0, useAmber = false) {
    const cl = new THREE.Group();
    cl.position.set(cx, 0, cz);
    cl.rotation.y = rotY;
    cl.scale.setScalar(scale);

    const capM = useAmber ? amberCapMat : cyanCapMat;
    const gillM = useAmber ? amberGillMat : cyanGillMat;

    [
      { x: 0.0, z: 0.0, s: 1.15, tiltX: 0.08, tiltZ: -0.06 },
      { x: 0.11, z: 0.06, s: 0.82, tiltX: 0.18, tiltZ: -0.22 },
      { x: -0.09, z: 0.08, s: 0.72, tiltX: -0.14, tiltZ: 0.24 },
      { x: 0.04, z: -0.10, s: 0.58, tiltX: -0.22, tiltZ: -0.12 },
      { x: -0.13, z: -0.05, s: 0.46, tiltX: 0.12, tiltZ: 0.28 }
    ].forEach((sp) => {
      const m = new THREE.Group();
      m.position.set(sp.x, 0, sp.z);
      m.rotation.set(sp.tiltX, Math.random() * Math.PI * 2, sp.tiltZ);
      m.scale.setScalar(sp.s);

      const stem = new THREE.Mesh(sharedStemGeo, mushStemMat);
      stem.position.y = 0.065;
      m.add(stem);

      const cap = new THREE.Mesh(sharedCapGeo, capM);
      cap.position.y = 0.115;
      m.add(cap);

      const gill = new THREE.Mesh(sharedGlowDiscGeo, gillM);
      gill.rotation.x = Math.PI / 2;
      gill.position.y = 0.118;
      m.add(gill);

      cl.add(m);
    });

    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.MeshBasicMaterial({
        map: useAmber ? amberGlowTex : cyanGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.013;
    cl.add(halo);
    group.add(cl);
  }

  addMushroomCluster(-1.62, 3.74, 0.92, 0.4, false);
  addMushroomCluster(1.66, 3.70, 0.78, -0.7, true);
  addMushroomCluster(7.05, -8.35, 1.32, 0.8, false);
  addMushroomCluster(-8.42, -5.82, 1.25, 1.2, true);
  addMushroomCluster(-8.45, 2.52, 1.05, -0.4, false);
  addMushroomCluster(8.42, 2.48, 1.18, 2.1, false);
  addMushroomCluster(-3.35, -9.12, 0.85, 0.2, true);

  // Drifting Glowing Fireflies
  const fireflyCount = IS_MOBILE ? 34 : 58;
  const ffPos = new Float32Array(fireflyCount * 3);
  const ffCol = new Float32Array(fireflyCount * 3);
  const ffBase = [];
  const tmpCol = new THREE.Color();

  for (let i = 0; i < fireflyCount; i++) {
    const bx = (Math.random() - 0.5) * 14.5;
    const by = 0.35 + Math.random() * 3.85;
    const bz = (Math.random() - 0.5) * 15.0;
    ffPos[i * 3] = bx;
    ffPos[i * 3 + 1] = by;
    ffPos[i * 3 + 2] = bz;

    const hex = i % 3 === 0 ? '#4af7cf' : '#f2c96b';
    tmpCol.set(hex);
    ffCol[i * 3] = tmpCol.r;
    ffCol[i * 3 + 1] = tmpCol.g;
    ffCol[i * 3 + 2] = tmpCol.b;

    ffBase.push({
      bx, by, bz,
      r: tmpCol.r, g: tmpCol.g, b: tmpCol.b,
      ph1: Math.random() * Math.PI * 2,
      ph2: Math.random() * Math.PI * 2,
      spd: 0.45 + Math.random() * 0.65,
      ampX: 0.28 + Math.random() * 0.55,
      ampY: 0.16 + Math.random() * 0.35,
      ampZ: 0.28 + Math.random() * 0.55
    });
  }

  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  ffGeo.setAttribute('color', new THREE.BufferAttribute(ffCol, 3));

  const ffTex = makeRadialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);
  const ffMat = new THREE.PointsMaterial({
    size: IS_MOBILE ? 0.16 : 0.14,
    map: ffTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.frustumCulled = false;
  group.add(fireflies);

  // ---------- 9. Exposed Ceiling Steel Beams + Suspended Supercar-Bay LED Frames ----------
  [-7.2, -3.6, 0, 3.6, 7.2].forEach((bz) => {
    addBox(group, W, 0.24, 0.22, darkSteelMat, 0, H - 0.12, bz);
  });

  const frameY = 5.38;
  const frameW = 3.2;
  const frameD = 1.9;
  const tubeT = 0.07;

  [-2.6, 0, 2.6].forEach((fz) => {
    const fGroup = new THREE.Group();
    fGroup.position.set(0, frameY, fz);

    const buildBar = (w, d, x, z) => {
      addBox(fGroup, w, 0.06, d, darkSteelMat, x, 0.03, z);
      addBox(fGroup, w - 0.01, 0.025, d - 0.01, ledCoolMat, x, -0.01, z);
    };

    buildBar(frameW, tubeT, 0, frameD / 2);
    buildBar(frameW, tubeT, 0, -frameD / 2);
    buildBar(tubeT, frameD, frameW / 2, 0);
    buildBar(tubeT, frameD, -frameW / 2, 0);

    [
      [-frameW / 2 + 0.12, -frameD / 2 + 0.12],
      [frameW / 2 - 0.12, -frameD / 2 + 0.12],
      [-frameW / 2 + 0.12, frameD / 2 - 0.12],
      [frameW / 2 - 0.12, frameD / 2 - 0.12]
    ].forEach(([rx, rz]) => {
      const rodH = H - frameY;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, rodH, 6), darkSteelMat);
      rod.position.set(rx, rodH / 2, rz);
      fGroup.add(rod);
    });

    group.add(fGroup);
  });

  const bayLight = new THREE.PointLight('#eef3ff', 14, 22, 1.4);
  bayLight.position.set(0, 4.9, 0);
  group.add(bayLight);

  let animT = 0;
  function update(dt, paused = false) {
    if (reflector) reflector.visible = !paused;
    if (paused) return;
    animT += Math.min(0.05, dt || 0.016);
    const posArr = ffGeo.attributes.position.array;
    const colArr = ffGeo.attributes.color.array;

    for (let i = 0; i < fireflyCount; i++) {
      const f = ffBase[i];
      const t = animT * f.spd;
      posArr[i * 3] = f.bx + Math.sin(t + f.ph1) * f.ampX;
      posArr[i * 3 + 1] = f.by + Math.sin(t * 0.85 + f.ph2) * f.ampY;
      posArr[i * 3 + 2] = f.bz + Math.cos(t * 0.72 + f.ph1) * f.ampZ;

      const pulse = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(animT * 2.1 + f.ph2 * 2.5));
      colArr[i * 3] = f.r * pulse;
      colArr[i * 3 + 1] = f.g * pulse;
      colArr[i * 3 + 2] = f.b * pulse;
    }
    ffGeo.attributes.position.needsUpdate = true;
    ffGeo.attributes.color.needsUpdate = true;

    mushroomMats[0].emissiveIntensity = 1.05 + 0.35 * Math.sin(animT * 1.35);
    mushroomMats[1].emissiveIntensity = 0.95 + 0.30 * Math.cos(animT * 1.15);
  }

  return { group, update, loadProps };
}
