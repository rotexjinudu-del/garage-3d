import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

const IS_MOBILE =
  typeof window !== 'undefined' &&
  (window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 820);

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
  rctx.fillStyle = 'rgb(112,112,112)';
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 6 + Math.random() * 22;
    const v = 76 + Math.floor(Math.random() * 88);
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
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');

  const drawSignBase = () => {
    ctx.fillStyle = '#101218';
    ctx.fillRect(0, 0, 512, 160);

    for (let y = 0; y < 160; y += 2) {
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      ctx.fillRect(0, y, 512, 1);
    }

    ctx.strokeStyle = '#383d4a';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 502, 150);

    ctx.fillStyle = '#c81e3a';
    ctx.fillRect(20, 24, 10, 112);

    ctx.fillStyle = '#38f2c8';
    ctx.font = '700 26px system-ui, -apple-system, sans-serif';
    ctx.fillText('GARAGE LAB', 228, 72);

    ctx.fillStyle = '#9ca3af';
    ctx.font = '600 15px monospace';
    ctx.fillText('BAY 01  •  TUNING, PARTS & DIAGNOSTICS', 46, 128);

    ctx.fillStyle = '#6b7280';
    [
      [16, 16], [496, 16], [16, 144], [496, 144]
    ].forEach(([rx, ry]) => {
      ctx.beginPath();
      ctx.arc(rx, ry, 4, 0, Math.PI * 2);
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
    drawSignBase();
    const maxW = 168;
    const maxH = 74;
    const ratio = Math.min(maxW / (logoImg.width || 1), maxH / (logoImg.height || 1));
    const dw = Math.round((logoImg.width || 1) * ratio);
    const dh = Math.round((logoImg.height || 1) * ratio);
    const dx = 44 + Math.round((maxW - dw) * 0.5);
    const dy = 22 + Math.round((maxH - dh) * 0.5);

    ctx.save();
    // Knock out black box automatically if logo is a non-transparent JPEG
    if (/\.jpe?g$/i.test('/mahd-logo.jpg')) {
      ctx.globalCompositeOperation = 'screen';
    }
    ctx.drawImage(logoImg, dx, dy, dw, dh);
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
    { label: 'BOOST', val: '1.45 BAR', pct: 0.68, col: '#f59e0b' },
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

  // ---------- Core Shared PBR Materials ----------
  // Translucent sealed epoxy floor over live planar Reflector for ray-traced floor reflections
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorMap,
    roughnessMap: floorRough,
    roughness: 0.34,
    metalness: 0.18,
    envMapIntensity: 0.95,
    transparent: true,
    opacity: IS_MOBILE ? 0.80 : 0.75,
    depthWrite: false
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
    roughness: 0.46,
    metalness: 0.68,
    envMapIntensity: 0.8
  });

  const brushedMetalMat = new THREE.MeshStandardMaterial({
    color: '#7a8190',
    roughness: 0.28,
    metalness: 0.88
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#d4d8e2',
    roughness: 0.16,
    metalness: 0.96
  });

  const crimsonToolMat = new THREE.MeshStandardMaterial({
    color: '#9e1929',
    roughness: 0.30,
    metalness: 0.46,
    envMapIntensity: 0.85
  });

  const rubberMat = new THREE.MeshStandardMaterial({
    color: '#141519',
    roughness: 0.88,
    metalness: 0.04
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

  const addBox = (parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, shadow = false) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    if (shadow && !IS_MOBILE) m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // ---------- 1. Live Planar Reflection Floor + Epoxy Overlay + Dedicated Crisp Shadow Catcher ----------
  const reflectRes = IS_MOBILE ? 512 : 1024;
  const reflector = new Reflector(new THREE.PlaneGeometry(W, D), {
    clipBias: 0.003,
    textureWidth: reflectRes,
    textureHeight: reflectRes,
    color: 0x626a7c
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = 0.0;
  group.add(reflector);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.004;
  floor.receiveShadow = true;
  group.add(floor);

  // Crisp real-time directional shadow catcher over the reflective epoxy
  const shadowCatcher = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.ShadowMaterial({ opacity: 0.50, depthWrite: false })
  );
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.position.y = 0.006;
  shadowCatcher.receiveShadow = true;
  group.add(shadowCatcher);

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

  // Soft chassis ambient occlusion shadow (complements the real directional car shadow)
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.15, 5.75),
    new THREE.MeshBasicMaterial({
      map: makeRadialTexture('rgba(0,0,0,0.62)', 'rgba(0,0,0,0)'),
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

  // ---------- 4. Rear Feature Wall, Workbench, Pegboard & Industrial Shelving (-Z) ----------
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
  const benchD = 0.72;
  const benchTopY = benchH + 0.055;
  const benchZ = backZ + benchD / 2 + 0.05;
  addBox(group, benchW, benchH, benchD, darkSteelMat, 0, benchH / 2, benchZ, 0, 0, 0, true);
  addBox(group, benchW + 0.08, 0.055, benchD + 0.06, brushedMetalMat, 0, benchH + 0.028, benchZ + 0.01);

  for (let d = 0; d < 4; d++) {
    const dx = -benchW / 2 + 0.7 + d * (benchW / 4);
    [0.34, 0.64].forEach((dy) => {
      addBox(group, 0.55, 0.026, 0.03, brushedMetalMat, dx, dy, backZ + benchD + 0.08);
    });
  }

  // Backlit Steel Pegboard above Workbench
  const pegW = 5.2;
  const pegH = 1.12;
  const pegY = 1.66;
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

  // Wall-mounted Brushed Metal Shop Plaque ("maHd GARAGE LAB")
  const signMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 0.78, 0.04),
    new THREE.MeshStandardMaterial({
      map: createShopSignTexture(maxAniso),
      roughness: 0.36,
      metalness: 0.62
    })
  );
  signMesh.position.set(-5.75, 2.75, backZ + 0.06);
  group.add(signMesh);

  // Heavy-Duty 4-Tier Industrial Shelving Rack (Back-Right) — hosts real Poly Haven oil/spray props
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

  const shelfYs = [0.22, 0.84, 1.46, 2.04];
  shelfYs.forEach((sy) => {
    addBox(rackG, rackW, 0.04, rackD, gunmetalMat, 0, sy, 0);
    addBox(rackG, rackW + 0.02, 0.055, 0.025, crimsonToolMat, 0, sy, rackD / 2 + 0.005);
  });
  group.add(rackG);

  // 55-Gallon Matte-Black Racing Oil Drum + Chrome Rotary Pump (Back-Right Corner)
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

  // Glowing OBD-II Diagnostic Cart (Left Bay, Front-Side)
  const leftX = -W / 2;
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

  // Low-profile Hydraulic Floor Jack & Oil Drain Catch Pan (Service Zone — Clear of Door Arcs)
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

  // ---------- 5. Real Scanned CC0 Poly Haven Garage Tools & Props (Async Streaming) ----------
  const propLoader = new GLTFLoader();
  propLoader.setCrossOrigin('anonymous');

  function loadAndPlaceProp(url, placements, targetHeight = null) {
    propLoader.load(
      url,
      (gltf) => {
        const src = gltf.scene;
        src.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(src);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());

        const norm = new THREE.Group();
        const scale = targetHeight && size.y > 0.001 ? targetHeight / size.y : 1.0;
        src.scale.setScalar(scale);
        src.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        norm.add(src);

        norm.traverse((obj) => {
          if (!obj.isMesh) return;
          obj.castShadow = !IS_MOBILE;
          obj.receiveShadow = true;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (!m) return;
            m.envMapIntensity = 1.05;
            ['map', 'normalMap', 'roughnessMap', 'metalnessMap'].forEach((k) => {
              if (m[k] && m[k].anisotropy > maxAniso) m[k].anisotropy = maxAniso;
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
      },
      undefined,
      (err) => console.warn(`Garage prop skipped (${url}):`, err?.message || err)
    );
  }

  // Real Metal Tool Chest (Back-Left beside Workbench)
  loadAndPlaceProp(POLYHAVEN_PROPS.toolChest, [
    { x: -4.85, y: 0, z: backZ + 0.56, ry: 0.04 }
  ], 1.18);

  // Real Rolling Mechanic Tool Cart (Left Wall Bay + Right Wall Bay)
  loadAndPlaceProp(POLYHAVEN_PROPS.toolCart, [
    { x: leftX + 1.18, y: 0, z: -0.65, ry: 1.32 },
    { x: W / 2 - 1.22, y: 0, z: -3.95, ry: -1.25 }
  ], 0.96);

  // Real Industrial Drill Press (Back-Left Corner)
  loadAndPlaceProp(POLYHAVEN_PROPS.drillPress, [
    { x: -7.15, y: 0, z: backZ + 0.82, ry: 0.42 }
  ], 1.62);

  // Real Metal Toolboxes (Workbench + Floor next to Jack)
  loadAndPlaceProp(POLYHAVEN_PROPS.toolbox, [
    { x: 1.85, y: benchTopY, z: benchZ + 0.02, ry: -0.22 },
    { x: 3.72, y: 0, z: -2.25, ry: -0.58 }
  ], 0.28);

  // Real Plastic Oil / Racing Fuel Jerrycans (Shelving Rack, Oil Drum & Right Bay)
  loadAndPlaceProp(POLYHAVEN_PROPS.jerrycan, [
    { x: rackX - 0.72, y: 0.24, z: rackZ + 0.02, ry: 0.14 },
    { x: rackX - 0.28, y: 0.24, z: rackZ - 0.02, ry: -0.18 },
    { x: rackX + 0.35, y: 1.48, z: rackZ + 0.01, ry: 0.08, s: 0.84 },
    { x: 6.95, y: 0, z: backZ + 1.15, ry: -0.45 },
    { x: W / 2 - 0.78, y: 0, z: 3.85, ry: -1.35 },
    { x: 3.78, y: 0, z: 1.92, ry: -0.82, s: 0.85 }
  ], 0.42);

  // Real Scanned Tires (Stacked & Leaning along Left & Right Bays + Front Door Flank)
  loadAndPlaceProp(POLYHAVEN_PROPS.tyre, [
    { x: leftX + 0.78, y: 0, z: -4.45, ry: 0.3 },
    { x: leftX + 0.78, y: 0.26, z: -4.45, ry: 1.1 },
    { x: leftX + 0.78, y: 0.52, z: -4.45, ry: 2.1 },
    { x: leftX + 0.48, y: 0.34, z: -3.55, rx: Math.PI / 2, ry: 0.15, rz: Math.PI / 2 },
    { x: W / 2 - 0.78, y: 0, z: 0.65, ry: 0.5 },
    { x: W / 2 - 0.78, y: 0.26, z: 0.65, ry: 1.7 },
    { x: W / 2 - 0.78, y: 0.52, z: 0.65, ry: 2.8 },
    { x: -6.15, y: 0, z: D / 2 - 0.82, ry: 0.2 },
    { x: -6.15, y: 0.26, z: D / 2 - 0.82, ry: 1.4 }
  ], 0.27);

  // Real Spray Paint / Brake Cleaner / Lube Bottles (Workbench & Shelving Rack)
  loadAndPlaceProp(POLYHAVEN_PROPS.sprays, [
    { x: -1.45, y: benchTopY, z: benchZ - 0.08, ry: 0.25 },
    { x: rackX - 0.55, y: 0.86, z: rackZ + 0.02, ry: 0.05 },
    { x: rackX + 0.42, y: 0.86, z: rackZ - 0.02, ry: -0.35 },
    { x: rackX - 0.45, y: 1.48, z: rackZ + 0.03, ry: 0.4 }
  ], 0.24);

  // Real Combination Wrenches (Workbench & Hanging on Pegboard)
  loadAndPlaceProp(POLYHAVEN_PROPS.wrench, [
    { x: -0.55, y: benchTopY + 0.004, z: benchZ + 0.14, ry: 0.42, s: 1.25 },
    { x: -0.24, y: benchTopY + 0.004, z: benchZ + 0.10, ry: 0.78, s: 1.05 },
    { x: 0.22, y: benchTopY + 0.004, z: benchZ + 0.15, ry: -0.35, s: 1.40 },
    { x: -1.65, y: pegY - 0.12, z: pegZ + 0.06, rx: Math.PI / 2, ry: 0, rz: 0, s: 1.45 },
    { x: -1.35, y: pegY - 0.08, z: pegZ + 0.06, rx: Math.PI / 2, ry: 0, rz: 0, s: 1.25 },
    { x: -1.08, y: pegY - 0.05, z: pegZ + 0.06, rx: Math.PI / 2, ry: 0, rz: 0, s: 1.05 }
  ], null);

  // ---------- 6. maHd Brand Alias: Bioluminescent Mushrooms & Drifting Fireflies ----------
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
    emissive: '#f5a623',
    emissiveIntensity: 1.25,
    roughness: 0.38
  });
  const amberGillMat = new THREE.MeshBasicMaterial({ color: '#ffd97d', side: THREE.DoubleSide });

  const cyanGlowTex = makeRadialTexture('rgba(56, 242, 200, 0.34)', 'rgba(56, 242, 200, 0)', 128);
  const amberGlowTex = makeRadialTexture('rgba(245, 176, 65, 0.32)', 'rgba(245, 176, 65, 0)', 128);

  const mushroomMats = [cyanCapMat, amberCapMat];

  function addMushroomCluster(cx, cz, scale = 1.0, rotY = 0, useAmber = false) {
    const cl = new THREE.Group();
    cl.position.set(cx, 0, cz);
    cl.rotation.y = rotY;
    cl.scale.setScalar(scale);

    const capM = useAmber ? amberCapMat : cyanCapMat;
    const gillM = useAmber ? amberGillMat : cyanGillMat;

    const specs = [
      { x: 0.0, z: 0.0, s: 1.15, tiltX: 0.08, tiltZ: -0.06 },
      { x: 0.11, z: 0.06, s: 0.82, tiltX: 0.18, tiltZ: -0.22 },
      { x: -0.09, z: 0.08, s: 0.72, tiltX: -0.14, tiltZ: 0.24 },
      { x: 0.04, z: -0.10, s: 0.58, tiltX: -0.22, tiltZ: -0.12 },
      { x: -0.13, z: -0.05, s: 0.46, tiltX: 0.12, tiltZ: 0.28 }
    ];

    specs.forEach((sp) => {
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

    // Subtle bioluminescent ground halo (zero dynamic PointLight cost)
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

  // Place organic maHd mushroom clusters along damp bay corners, drain edges & drum base
  addMushroomCluster(-1.62, 3.74, 0.92, 0.4, false);
  addMushroomCluster(1.66, 3.70, 0.78, -0.7, true);
  addMushroomCluster(7.05, -8.35, 1.32, 0.8, false);
  addMushroomCluster(-8.42, -5.82, 1.25, 1.2, true);
  addMushroomCluster(-8.45, 2.52, 1.05, -0.4, false);
  addMushroomCluster(8.42, 2.48, 1.18, 2.1, false);
  addMushroomCluster(-3.35, -9.12, 0.85, 0.2, true);

  // Drifting Glowing Fireflies (maHd Atmosphere)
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

    // 65% warm amber-gold fireflies, 35% bioluminescent cyan-mint matching the mushrooms
    const hex = i % 3 === 0 ? '#4af7cf' : '#ffd166';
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

  // ---------- 7. Exposed Ceiling Steel Beams + Suspended Supercar-Bay LED Frames ----------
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
  function update(dt) {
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

    // Gentle organic bioluminescent breathing on mushrooms
    const glowBreath = 1.05 + 0.35 * Math.sin(animT * 1.35);
    mushroomMats[0].emissiveIntensity = glowBreath;
    mushroomMats[1].emissiveIntensity = 0.95 + 0.30 * Math.cos(animT * 1.15);
  }

  return { group, update };
}
