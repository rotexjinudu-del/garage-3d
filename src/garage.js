import * as THREE from 'three';

const IS_MOBILE =
  typeof window !== 'undefined' &&
  (window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 820);

function makeRadialTexture(innerColor, outerColor) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  g.addColorStop(0, innerColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function createFloorTextures(maxAnisotropy) {
  const size = 512;

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dctx = diffCanvas.getContext('2d');

  dctx.fillStyle = '#202229';
  dctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 5;
    const v = 26 + Math.floor(Math.random() * 20);
    dctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.16)`;
    dctx.fillRect(x, y, r, r);
  }

  dctx.strokeStyle = 'rgba(8, 9, 12, 0.72)';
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
  rctx.fillStyle = 'rgb(138,138,138)';
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rad = 6 + Math.random() * 22;
    const v = 105 + Math.floor(Math.random() * 75);
    rctx.fillStyle = `rgba(${v},${v},${v},0.14)`;
    rctx.beginPath();
    rctx.arc(x, y, rad, 0, Math.PI * 2);
    rctx.fill();
  }
  rctx.strokeStyle = 'rgb(230,230,230)';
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

  ctx.fillStyle = '#1b1d24';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 22 + Math.floor(Math.random() * 18);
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
  const pts = [
    [64, 64], [size - 64, 64],
    [64, size / 2 - 64], [size - 64, size / 2 - 64],
    [64, size / 2 + 64], [size - 64, size / 2 + 64],
    [64, size - 64], [size - 64, size - 64]
  ];
  pts.forEach(([px, py]) => {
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
  ctx.fillStyle = '#181b22';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#07080b';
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

  ctx.fillStyle = '#12141a';
  ctx.fillRect(0, 0, 512, 160);

  // Subtle brushed lines
  for (let y = 0; y < 160; y += 2) {
    ctx.fillStyle = `rgba(255,255,255,${0.015 + Math.random() * 0.02})`;
    ctx.fillRect(0, y, 512, 1);
  }

  ctx.strokeStyle = '#383d4a';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 502, 150);

  // Crimson racing stripe accent
  ctx.fillStyle = '#c81e3a';
  ctx.fillRect(20, 24, 10, 112);

  ctx.fillStyle = '#f4f4f5';
  ctx.font = 'bold 54px system-ui, -apple-system, sans-serif';
  ctx.fillText('maHd', 46, 78);

  ctx.fillStyle = '#e11d48';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('MOTORSPORT', 202, 74);

  ctx.fillStyle = '#9ca3af';
  ctx.font = '600 17px monospace';
  ctx.fillText('GARAGE BAY 01  •  TUNING & DIAGNOSTICS', 46, 122);

  // Corner rivets
  ctx.fillStyle = '#6b7280';
  [
    [16, 16], [496, 16], [16, 144], [496, 144]
  ].forEach(([rx, ry]) => {
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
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
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('MAHD OBD-II LIVE TELEMETRY', 14, 18);

  const metrics = [
    { label: 'OIL TEMP', val: '92°C', pct: 0.74, col: '#22c55e' },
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

function createGaugeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f3f4f6';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Red danger arc
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(64, 64, 42, -0.3, 0.75);
  ctx.stroke();

  // Needle
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(96, 36);
  ctx.stroke();

  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(64, 64, 7, 0, Math.PI * 2);
  ctx.fill();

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
  const blobs = [
    [128, 128, 72, 0.55],
    [164, 114, 42, 0.42],
    [94, 148, 38, 0.36],
    [144, 166, 30, 0.32]
  ];
  blobs.forEach(([bx, by, br, op]) => {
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
  g.addColorStop(0.2, 'rgba(5,6,8,0.22)');
  g.addColorStop(0.8, 'rgba(5,6,8,0.22)');
  g.addColorStop(1, 'rgba(5,6,8,0)');
  ctx.fillStyle = g;
  ctx.fillRect(18, 0, 26, 256);
  ctx.fillRect(84, 0, 26, 256);
  return new THREE.CanvasTexture(c);
}

function createIntercoolerTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#4b5563';
  for (let y = 4; y < 128; y += 8) {
    ctx.fillRect(0, y, 256, 3);
  }
  ctx.fillStyle = 'rgba(17,24,39,0.25)';
  for (let x = 0; x < 256; x += 6) {
    ctx.fillRect(x, 0, 2, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildGarage(scene, renderer) {
  const group = new THREE.Group();
  scene.add(group);

  const W = 18;   // X: -9 to +9
  const D = 19;   // Z: -9.5 (back wall) to +9.5 (roll-up garage door)
  const H = 6.2;  // Ceiling height

  const maxAniso = Math.min(IS_MOBILE ? 2 : 4, renderer.capabilities.getMaxAnisotropy());
  const { map: floorMap, roughnessMap: floorRough } = createFloorTextures(maxAniso);
  const wallTex = createWallTexture(maxAniso);

  // ---------- Core Shared PBR Materials ----------
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorMap,
    roughnessMap: floorRough,
    roughness: 0.52,
    metalness: 0.14,
    envMapIntensity: 0.85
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
    roughness: 0.30,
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

  const cobaltToolMat = new THREE.MeshStandardMaterial({
    color: '#1d4ed8',
    roughness: 0.38,
    metalness: 0.32
  });

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: '#8c6b48',
    roughness: 0.32,
    metalness: 0.84
  });

  const burntTiMat = new THREE.MeshStandardMaterial({
    color: '#4f5d96',
    roughness: 0.24,
    metalness: 0.92
  });

  const rubberMat = new THREE.MeshStandardMaterial({
    color: '#141519',
    roughness: 0.88,
    metalness: 0.04
  });

  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: '#d99b18',
    roughness: 0.44,
    metalness: 0.18
  });

  const ragMat = new THREE.MeshStandardMaterial({
    color: '#8f242c',
    roughness: 0.95,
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
    opacity: 0.24,
    depthWrite: false
  });

  // Helper to place quick boxes cleanly
  const addBox = (parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };

  // ---------- 1. Epoxy Concrete Floor, Bay Markings, Drain, Tire Tracks & Oil Sheen ----------
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  const bayW = 3.8;
  const bayD = 6.4;
  const lineT = 0.035;
  const addBayStrip = (w, d, x, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), bayLineMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.004, z);
    group.add(m);
  };
  addBayStrip(bayW, lineT, 0, bayD / 2);
  addBayStrip(bayW, lineT, 0, -bayD / 2);
  addBayStrip(lineT, bayD, bayW / 2, 0);
  addBayStrip(lineT, bayD, -bayW / 2, 0);

  // Worn yellow/black hazard tape strips at the 4 bay corners
  const hazardMat = new THREE.MeshBasicMaterial({
    map: createHazardTexture(),
    transparent: true,
    opacity: 0.58,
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
    strip.position.set(hx, 0.005, hz);
    group.add(strip);
  });

  // Recessed metallic concrete trench drain at bay entrance
  const drain = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 0.24),
    new THREE.MeshStandardMaterial({
      map: createFloorGrateTexture(),
      roughness: 0.45,
      metalness: 0.78
    })
  );
  drain.rotation.x = -Math.PI / 2;
  drain.position.set(0, 0.005, 3.72);
  group.add(drain);

  // Subtle rubber entry tire tracks leading from roll-up door into bay
  const tireTrackTex = createTireMarkTexture();
  const trackMat = new THREE.MeshBasicMaterial({
    map: tireTrackTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false
  });
  [-0.84, 0.84].forEach((tx) => {
    const track = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 5.4), trackMat);
    track.rotation.x = -Math.PI / 2;
    track.position.set(tx, 0.003, 5.4);
    group.add(track);
  });

  // Subtle glossy floor oil smudges near service area & engine stand
  const oilStainMat = new THREE.MeshStandardMaterial({
    map: createOilStainTexture(),
    transparent: true,
    opacity: 0.72,
    roughness: 0.08,
    metalness: 0.35,
    depthWrite: false
  });
  [
    [3.35, 1.55, 0.95, 0.4],
    [7.4, -4.1, 1.15, 1.7],
    [3.15, -1.75, 0.75, 2.4]
  ].forEach(([ox, oz, sz, rot]) => {
    const stain = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), oilStainMat);
    stain.rotation.x = -Math.PI / 2;
    stain.rotation.z = rot;
    stain.position.set(ox, 0.005, oz);
    group.add(stain);
  });

  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 5.9),
    new THREE.MeshBasicMaterial({
      map: makeRadialTexture('rgba(0,0,0,0.9)', 'rgba(0,0,0,0)'),
      transparent: true,
      depthWrite: false
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.008;
  group.add(contactShadow);

  // ---------- 2. Walls & Ceiling ----------
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), wallMat);
  leftWall.position.set(-W / 2, H / 2, 0);
  leftWall.rotation.y = Math.PI / 2;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), wallMat);
  rightWall.position.set(W / 2, H / 2, 0);
  rightWall.rotation.y = -Math.PI / 2;
  group.add(rightWall);

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat);
  backWall.position.set(0, H / 2, -D / 2);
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

  // ---------- 3. Structural Side Pillars + Vertical LED Accent Strips ----------
  const pillarZs = [-6.2, -2.1, 2.1, 6.2];
  pillarZs.forEach((pz) => {
    [-1, 1].forEach((side) => {
      addBox(group, 0.46, H, 0.52, pillarMat, side * (W / 2 - 0.23), H / 2, pz);
      addBox(group, 0.025, H - 1.4, 0.05, ledWarmMat, side * (W / 2 - 0.47), H / 2 + 0.1, pz);
    });
  });

  [-1, 1].forEach((side) => {
    addBox(group, 0.04, 0.045, D - 1.2, ledCoolMat, side * (W / 2 - 0.05), H - 0.42, 0);
  });

  // ---------- 4. Front Sectional Roll-Up Glass & Aluminum Garage Door (+Z) ----------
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

  // ---------- 5. Rear Feature Wall, Workbench & Tool Pegboard (-Z) ----------
  const backZ = -D / 2;
  const slatCount = 34;
  const slatSpan = 7.8;
  for (let i = 0; i < slatCount; i++) {
    const x = -slatSpan / 2 + (i / (slatCount - 1)) * slatSpan;
    addBox(group, 0.09, H - 1.35, 0.08, slatMat, x, 1.05 + (H - 1.35) / 2, backZ + 0.06);
  }
  addBox(group, slatSpan + 0.4, 0.055, 0.06, ledWarmMat, 0, H - 0.34, backZ + 0.12);

  // Workbench body & brushed steel top
  const benchW = 5.6;
  const benchH = 0.92;
  const benchD = 0.68;
  const benchTopY = benchH + 0.055;
  addBox(group, benchW, benchH, benchD, darkSteelMat, 0, benchH / 2, backZ + benchD / 2 + 0.04);
  addBox(group, benchW + 0.08, 0.055, benchD + 0.06, brushedMetalMat, 0, benchH + 0.028, backZ + benchD / 2 + 0.05);

  for (let d = 0; d < 4; d++) {
    const dx = -benchW / 2 + 0.7 + d * (benchW / 4);
    [0.34, 0.64].forEach((dy) => {
      addBox(group, 0.55, 0.026, 0.03, brushedMetalMat, dx, dy, backZ + benchD + 0.06);
    });
  }

  // Wall-mounted Perforated Tool Pegboard + Task LED Bar above workbench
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
  // Subtle upper shelf + warm LED task bar
  addBox(group, pegW + 0.08, 0.04, 0.24, darkSteelMat, 0, pegY + pegH / 2 + 0.04, pegZ + 0.11);
  addBox(group, pegW - 0.2, 0.02, 0.03, ledWarmMat, 0, pegY + pegH / 2 + 0.012, pegZ + 0.16);

  // Hanging Tools on Pegboard (graduated wrenches, ratchets, screwdrivers, mallet, saw)
  const toolZ = pegZ + 0.055;
  // 9 graduated chrome combination wrenches
  for (let i = 0; i < 9; i++) {
    const wx = -2.25 + i * 0.14;
    const len = 0.20 + i * 0.028;
    addBox(group, 0.022, len, 0.010, chromeMat, wx, pegY + 0.24 - len * 0.35, toolZ);
    const head = new THREE.Mesh(new THREE.TorusGeometry(0.022 + i * 0.0016, 0.007, 6, 10), chromeMat);
    head.position.set(wx, pegY + 0.24 + len * 0.16, toolZ);
    group.add(head);
  }
  // 6 Screwdrivers (red & blue handles + chrome shafts)
  for (let i = 0; i < 6; i++) {
    const sx = -0.65 + i * 0.12;
    const handleMat = i % 2 === 0 ? crimsonToolMat : cobaltToolMat;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.11, 8), handleMat);
    handle.position.set(sx, pegY + 0.26, toolZ);
    group.add(handle);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.19, 6), chromeMat);
    shaft.position.set(sx, pegY + 0.11, toolZ);
    group.add(shaft);
  }
  // Torque wrench + ratchet mounted horizontally
  addBox(group, 0.64, 0.026, 0.024, chromeMat, 0.65, pegY + 0.25, toolZ);
  addBox(group, 0.18, 0.036, 0.032, rubberMat, 0.36, pegY + 0.25, toolZ);
  addBox(group, 0.42, 0.022, 0.022, chromeMat, 0.54, pegY + 0.08, toolZ);
  addBox(group, 0.14, 0.032, 0.028, crimsonToolMat, 0.34, pegY + 0.08, toolZ);
  // Rubber mallet + ball-peen hammer + caliper
  addBox(group, 0.028, 0.32, 0.022, slatMat, 1.48, pegY + 0.10, toolZ);
  addBox(group, 0.14, 0.075, 0.07, rubberMat, 1.48, pegY + 0.26, toolZ);
  addBox(group, 0.024, 0.28, 0.02, slatMat, 1.78, pegY + 0.10, toolZ);
  addBox(group, 0.11, 0.045, 0.042, gunmetalMat, 1.78, pegY + 0.24, toolZ);
  // Hanging timing belt / serpentine belt loop
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.014, 6, 16), rubberMat);
  belt.scale.set(0.68, 1.35, 1);
  belt.position.set(2.22, pegY + 0.06, toolZ);
  group.add(belt);

  // ---------- Workbench Surface Props (Vise, Brake Rotor + Caliper, Turbocharger, Toolbox) ----------
  const benchZ = backZ + benchD * 0.54 + 0.04;

  // 1. Cast-iron Bench Vise (left end of workbench)
  const viseG = new THREE.Group();
  viseG.position.set(-2.25, benchTopY, benchZ + 0.16);
  addBox(viseG, 0.22, 0.04, 0.26, cobaltToolMat, 0, 0.02, 0);
  addBox(viseG, 0.16, 0.16, 0.10, cobaltToolMat, 0, 0.12, -0.06);
  addBox(viseG, 0.16, 0.16, 0.08, cobaltToolMat, 0, 0.12, 0.09);
  addBox(viseG, 0.17, 0.04, 0.02, brushedMetalMat, 0, 0.18, -0.01);
  addBox(viseG, 0.17, 0.04, 0.02, brushedMetalMat, 0, 0.18, 0.05);
  const viseBar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 8), chromeMat);
  viseBar.rotation.z = Math.PI / 2;
  viseBar.position.set(0, 0.09, 0.16);
  viseG.add(viseBar);
  group.add(viseG);

  // 2. Drilled Brake Rotor + Crimson 6-Piston Caliper on a shop rag
  const brakeG = new THREE.Group();
  brakeG.position.set(-0.85, benchTopY, benchZ + 0.04);
  addBox(brakeG, 0.46, 0.008, 0.38, ragMat, 0, 0.004, 0, 0, 0.12, 0);
  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.028, 22), chromeMat);
  rotor.position.set(-0.04, 0.022, 0);
  brakeG.add(rotor);
  const rotorHat = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.10, 0.052, 16), gunmetalMat);
  rotorHat.position.set(-0.04, 0.034, 0);
  brakeG.add(rotorHat);
  const caliper = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.042, 8, 12, Math.PI * 0.48), crimsonToolMat);
  caliper.rotation.x = Math.PI / 2;
  caliper.rotation.z = -0.35;
  caliper.position.set(-0.04, 0.035, 0);
  brakeG.add(caliper);
  group.add(brakeG);

  // 3. Spare Twin-Scroll Turbocharger Assembly on Workbench
  const turboG = new THREE.Group();
  turboG.position.set(0.42, benchTopY, benchZ + 0.02);
  turboG.rotation.y = -0.35;
  const compHousing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.046, 10, 16), chromeMat);
  compHousing.position.set(-0.06, 0.135, 0);
  turboG.add(compHousing);
  const turboCore = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.12, 12), gunmetalMat);
  turboCore.rotation.z = Math.PI / 2;
  turboCore.position.set(0.01, 0.135, 0);
  turboG.add(turboCore);
  const exhHousing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.038, 10, 14), bronzeMat);
  exhHousing.position.set(0.08, 0.135, 0);
  turboG.add(exhHousing);
  const intakeCone = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.058, 0.11, 12), crimsonToolMat);
  intakeCone.rotation.z = Math.PI / 2;
  intakeCone.position.set(-0.15, 0.135, 0);
  turboG.add(intakeCone);
  addBox(turboG, 0.16, 0.03, 0.14, darkSteelMat, 0.01, 0.015, 0);
  group.add(turboG);

  // 4. Open Red Steel Cantilever Toolbox (right side of workbench)
  const boxG = new THREE.Group();
  boxG.position.set(1.85, benchTopY, benchZ + 0.02);
  boxG.rotation.y = -0.18;
  addBox(boxG, 0.56, 0.22, 0.25, crimsonToolMat, 0, 0.11, 0);
  addBox(boxG, 0.54, 0.05, 0.23, darkSteelMat, 0, 0.22, 0);
  // Open lid tilted back
  addBox(boxG, 0.56, 0.06, 0.24, crimsonToolMat, 0, 0.31, -0.16, -0.95, 0, 0);
  addBox(boxG, 0.22, 0.02, 0.02, chromeMat, 0, 0.38, -0.24);
  group.add(boxG);

  // ---------- 6. Reusable Part Builders (Performance Tire, Alloy Rim, Oil Jugs) ----------
  const tireSegR = IS_MOBILE ? 10 : 14;
  const tireSegT = IS_MOBILE ? 18 : 26;
  const sharedTireGeo = new THREE.TorusGeometry(0.245, 0.088, tireSegR, tireSegT);

  const buildTire = (parent, x, y, z, rx = 0, ry = 0, rz = 0, rimMat = null) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(x, y, z);
    tGroup.rotation.set(rx, ry, rz);

    const tire = new THREE.Mesh(sharedTireGeo, rubberMat);
    tire.scale.set(1, 1, 1.48); // Wide 305-section supercar tire profile
    tGroup.add(tire);

    if (rimMat) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.20, 18, 1, true), rimMat);
      barrel.rotation.x = Math.PI / 2;
      tGroup.add(barrel);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.07, 12), darkSteelMat);
      hub.rotation.x = Math.PI / 2;
      tGroup.add(hub);

      // 5 split-spoke alloy spokes
      for (let s = 0; s < 5; s++) {
        const a = (s / 5) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.39, 0.022), rimMat);
        spoke.rotation.z = a;
        spoke.position.z = 0.055;
        tGroup.add(spoke);
      }
    }

    parent.add(tGroup);
    return tGroup;
  };

  // ---------- 7. Back-Left Corner: Crimson Rolling Tool Cabinet, Air Compressor & maHd Sign ----------
  // 2-tier Snap-On style rolling tool chest (X = -4.95, Z = -9.02)
  const chestG = new THREE.Group();
  chestG.position.set(-4.95, 0, backZ + 0.44);
  // 4 caster wheels
  [
    [-0.56, -0.22], [0.56, -0.22], [-0.56, 0.22], [0.56, 0.22]
  ].forEach(([cx, cz]) => {
    const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 10), rubberMat);
    caster.rotation.z = Math.PI / 2;
    caster.position.set(cx, 0.048, cz);
    chestG.add(caster);
  });
  // Lower rolling cabinet
  addBox(chestG, 1.34, 0.94, 0.58, crimsonToolMat, 0, 0.56, 0);
  addBox(chestG, 1.36, 0.03, 0.60, rubberMat, 0, 1.045, 0);
  // Upper tool hutch
  addBox(chestG, 1.26, 0.48, 0.50, crimsonToolMat, 0, 1.30, -0.02);
  addBox(chestG, 1.28, 0.03, 0.52, darkSteelMat, 0, 1.55, -0.02);
  // Brushed aluminum drawer handles (lower + upper)
  [0.24, 0.42, 0.58, 0.74, 0.90].forEach((dy) => {
    addBox(chestG, 1.16, 0.024, 0.03, chromeMat, 0, dy, 0.305);
  });
  [1.16, 1.30, 1.44].forEach((dy) => {
    addBox(chestG, 1.08, 0.022, 0.028, chromeMat, 0, dy, 0.245);
  });
  // Chrome side push handle
  addBox(chestG, 0.08, 0.024, 0.42, chromeMat, 0.71, 0.94, 0);
  group.add(chestG);

  // Vertical Shop Air Compressor (X = -7.25, Z = -8.78)
  const compG = new THREE.Group();
  compG.position.set(-7.25, 0, backZ + 0.68);
  const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.86, 8, 16), crimsonToolMat);
  tank.position.set(0, 0.68, 0);
  compG.add(tank);
  // Tripod base legs
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    addBox(compG, 0.05, 0.20, 0.08, darkSteelMat, Math.cos(a) * 0.20, 0.10, Math.sin(a) * 0.20, 0, -a, 0);
  }
  // Top deck + electric motor + pump head
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 14), darkSteelMat);
  deck.position.set(0, 1.34, 0);
  compG.add(deck);
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 12), gunmetalMat);
  motor.rotation.z = Math.PI / 2;
  motor.position.set(-0.08, 1.48, 0);
  compG.add(motor);
  addBox(compG, 0.15, 0.22, 0.16, brushedMetalMat, 0.11, 1.47, 0);
  // Dual Pressure Gauges
  const gaugeTex = createGaugeTexture();
  const gaugeMat = new THREE.MeshBasicMaterial({ map: gaugeTex });
  [-0.08, 0.06].forEach((gx) => {
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.025, 14), chromeMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(gx, 1.24, 0.25);
    compG.add(dial);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.038, 14), gaugeMat);
    face.position.set(gx, 1.24, 0.264);
    compG.add(face);
  });
  // Coiled yellow air hose hanging on side
  for (let h = 0; h < 4; h++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.011, 6, 14), hazardYellowMat);
    coil.position.set(0.27, 0.86, -0.04 + h * 0.026);
    coil.rotation.y = Math.PI / 2;
    compG.add(coil);
  }
  group.add(compG);

  // Wall-mounted Brushed Metal Shop Plaque ("maHd MOTORSPORT // BAY 01")
  const signMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.75, 0.04),
    new THREE.MeshStandardMaterial({
      map: createShopSignTexture(maxAniso),
      roughness: 0.36,
      metalness: 0.62
    })
  );
  signMesh.position.set(-5.75, 2.75, backZ + 0.06);
  group.add(signMesh);

  // ---------- 8. Back-Right Corner: 4-Tier Oil & Parts Rack + 55-Gallon Oil Drum ----------
  const rackG = new THREE.Group();
  const rackW = 2.48;
  const rackH = 2.24;
  const rackD = 0.56;
  rackG.position.set(5.35, 0, backZ + 0.42);

  // 4 corner steel uprights
  [
    [-rackW / 2, -rackD / 2], [rackW / 2, -rackD / 2],
    [-rackW / 2, rackD / 2], [rackW / 2, rackD / 2]
  ].forEach(([ux, uz]) => {
    addBox(rackG, 0.05, rackH, 0.05, darkSteelMat, ux, rackH / 2, uz);
  });

  // 4 steel shelves + safety orange/red front beams
  const shelfYs = [0.22, 0.82, 1.44, 2.04];
  shelfYs.forEach((sy) => {
    addBox(rackG, rackW, 0.04, rackD, gunmetalMat, 0, sy, 0);
    addBox(rackG, rackW + 0.02, 0.055, 0.025, crimsonToolMat, 0, sy, rackD / 2 + 0.005);
  });
  group.add(rackG);

  // Instanced Motor Oil Jugs (20 jugs across shelves in gold, black, red, blue)
  const jugBodyGeo = new THREE.BoxGeometry(0.15, 0.27, 0.095);
  const jugCapGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.036, 8);
  const jugMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.36, metalness: 0.08 });
  const jugPlacements = [];
  const jugPalette = ['#d97706', '#18181b', '#b91c1c', '#1d4ed8', '#ca8a04'];
  // Shelf 3 (Y = 1.44): Row of 10 synthetic oil jugs
  for (let i = 0; i < 10; i++) {
    jugPlacements.push({
      x: 5.35 - 1.02 + i * 0.225,
      y: 1.44 + 0.02 + 0.135,
      z: backZ + 0.44 + (i % 2 === 0 ? 0.02 : -0.02),
      rotY: (Math.random() - 0.5) * 0.18,
      color: jugPalette[Math.floor(i / 2) % jugPalette.length]
    });
  }
  // Shelf 4 (Y = 2.04): Row of 6 oil jugs + 2 big coolant jugs
  for (let i = 0; i < 6; i++) {
    jugPlacements.push({
      x: 5.35 - 0.95 + i * 0.22,
      y: 2.04 + 0.02 + 0.135,
      z: backZ + 0.44,
      rotY: (Math.random() - 0.5) * 0.16,
      color: jugPalette[(i + 1) % jugPalette.length]
    });
  }
  // Extra 2 jugs on workbench & 2 by floor oil pan
  jugPlacements.push(
    { x: -1.62, y: benchTopY + 0.135, z: benchZ - 0.08, rotY: 0.25, color: '#d97706' },
    { x: -1.42, y: benchTopY + 0.135, z: benchZ - 0.10, rotY: -0.15, color: '#18181b' },
    { x: 3.68, y: 0.135, z: 1.98, rotY: -0.6, color: '#d97706' },
    { x: 3.85, y: 0.135, z: 1.76, rotY: -0.2, color: '#b91c1c' }
  );

  const jugInst = new THREE.InstancedMesh(jugBodyGeo, jugMat, jugPlacements.length);
  const capInst = new THREE.InstancedMesh(jugCapGeo, darkSteelMat, jugPlacements.length);
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  jugPlacements.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    jugInst.setMatrixAt(idx, dummy.matrix);
    jugInst.setColorAt(idx, tmpColor.set(p.color));

    dummy.position.set(p.x + Math.cos(p.rotY) * 0.036, p.y + 0.15, p.z - Math.sin(p.rotY) * 0.036);
    dummy.updateMatrix();
    capInst.setMatrixAt(idx, dummy.matrix);
  });
  jugInst.instanceMatrix.needsUpdate = true;
  if (jugInst.instanceColor) jugInst.instanceColor.needsUpdate = true;
  capInst.instanceMatrix.needsUpdate = true;
  group.add(jugInst, capInst);

  // Instanced Aerosol Brake Cleaner / Lube Spray Cans (Shelf 2 + Workbench)
  const canGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.21, 10);
  const canMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.28, metalness: 0.52 });
  const canList = [];
  const canColors = ['#dc2626', '#2563eb', '#eab308', '#e5e7eb', '#16a34a'];
  for (let i = 0; i < 10; i++) {
    canList.push({
      x: 5.35 - 1.05 + i * 0.095,
      y: 0.82 + 0.02 + 0.105,
      z: backZ + 0.48 + (i % 2) * 0.06,
      color: canColors[i % canColors.length]
    });
  }
  for (let i = 0; i < 4; i++) {
    canList.push({
      x: 1.05 + i * 0.09,
      y: benchTopY + 0.105,
      z: benchZ - 0.12,
      color: canColors[(i + 1) % canColors.length]
    });
  }
  const canInst = new THREE.InstancedMesh(canGeo, canMat, canList.length);
  canList.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    canInst.setMatrixAt(idx, dummy.matrix);
    canInst.setColorAt(idx, tmpColor.set(p.color));
  });
  canInst.instanceMatrix.needsUpdate = true;
  if (canInst.instanceColor) canInst.instanceColor.needsUpdate = true;
  group.add(canInst);

  // Parts Organizer Bins + Spare Coilover Struts on Rack Shelves 1 & 2
  for (let b = 0; b < 4; b++) {
    addBox(rackG, 0.28, 0.16, 0.36, b % 2 === 0 ? cobaltToolMat : crimsonToolMat, 0.15 + b * 0.31, 0.92, 0.02);
  }
  // Boxed brake pad cartons & heavy spare parts on bottom shelf (Y = 0.22)
  addBox(rackG, 0.48, 0.34, 0.42, slatMat, -0.82, 0.41, 0);
  addBox(rackG, 0.42, 0.28, 0.38, gunmetalMat, -0.28, 0.38, 0);
  addBox(rackG, 0.56, 0.32, 0.44, darkSteelMat, 0.34, 0.40, 0);
  // 2 Spare Coilover Suspension Struts lying on top shelf right
  [0.72, 0.98].forEach((cx) => {
    const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.46, 10), chromeMat);
    shock.rotation.x = Math.PI / 2;
    shock.position.set(cx, 2.13, 0);
    rackG.add(shock);
    for (let s = 0; s < 6; s++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.008, 6, 10), crimsonToolMat);
      coil.position.set(cx, 2.13, -0.14 + s * 0.052);
      rackG.add(coil);
    }
  });

  // 55-Gallon Matte-Black Racing Oil Drum + Chrome Rotary Drum Pump (X = +7.65, Z = -8.72)
  const drumG = new THREE.Group();
  drumG.position.set(7.65, 0, backZ + 0.78);
  const drumMat = new THREE.MeshStandardMaterial({
    map: createDrumLabelTexture(maxAniso),
    roughness: 0.44,
    metalness: 0.52
  });
  const drumCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.90, 20), drumMat);
  drumCyl.position.y = 0.45;
  drumCyl.rotation.y = -0.65;
  drumG.add(drumCyl);
  // Rolled steel stiffening ribs
  [0.04, 0.31, 0.59, 0.87].forEach((ry) => {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.304, 0.014, 6, 20), darkSteelMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = ry;
    drumG.add(rib);
  });
  // Rotary hand pump rising from top bung
  const pumpPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.52, 8), chromeMat);
  pumpPipe.position.set(0.08, 1.15, 0.06);
  drumG.add(pumpPipe);
  const pumpBody = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.07, 12), crimsonToolMat);
  pumpBody.rotation.z = Math.PI / 2;
  pumpBody.position.set(0.08, 1.38, 0.06);
  drumG.add(pumpBody);
  const pumpSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 8), chromeMat);
  pumpSpout.rotation.x = Math.PI / 2;
  pumpSpout.position.set(0.08, 1.35, 0.19);
  drumG.add(pumpSpout);
  group.add(drumG);

  // ---------- 9. Left Wall Bays (X = -9): Tire Rack, Alloy Rim Display, Exhaust, Service Cart & OBD ----------
  const leftX = -W / 2;

  // Bay A (Z = -4.2): Wall-mounted Tire Rack (6 wide slicks) + Floor Tire Stack (3 tires)
  const tireRackG = new THREE.Group();
  tireRackG.position.set(leftX + 0.38, 1.62, -4.15);
  addBox(tireRackG, 0.58, 0.045, 2.25, darkSteelMat, 0, 0, 0);
  addBox(tireRackG, 0.05, 0.05, 2.25, crimsonToolMat, 0.26, 0.02, 0);
  [-1.08, 1.08].forEach((bz) => {
    addBox(tireRackG, 0.62, 0.55, 0.05, darkSteelMat, -0.02, -0.26, bz);
  });
  for (let i = 0; i < 6; i++) {
    buildTire(tireRackG, 0.02, 0.34, -0.82 + i * 0.325, 0, Math.PI / 2, 0, i === 0 || i === 5 ? brushedMetalMat : null);
  }
  group.add(tireRackG);

  // Floor stack of 3 tires below rack
  for (let i = 0; i < 3; i++) {
    buildTire(group, leftX + 0.72, 0.13 + i * 0.258, -4.65, Math.PI / 2, 0, i * 0.35, i === 2 ? bronzeMat : null);
  }

  // Bay B (Z = 0.0): 3 Custom Alloy Wheels Mounted on Wall + Titanium Dual Exhaust + Rolling Service Cart
  const rimMats = [bronzeMat, chromeMat, darkSteelMat];
  [-0.95, 0, 0.95].forEach((rz, idx) => {
    addBox(group, 0.12, 0.08, 0.08, darkSteelMat, leftX + 0.06, 2.32, rz);
    const rim = new THREE.Group();
    rim.position.set(leftX + 0.22, 2.32, rz);
    rim.rotation.y = Math.PI / 2;
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.026, 8, 18), rimMats[idx]);
    rim.add(lip);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.18, 18, 1, true), rimMats[idx]);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.08;
    rim.add(barrel);
    for (let s = 0; s < 5; s++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.44, 0.02), rimMats[idx]);
      sp.rotation.z = (s / 5) * Math.PI * 2;
      rim.add(sp);
    }
    group.add(rim);
  });

  // Wall-mounted Titanium Exhaust System (dual mufflers + burnt-blue quad tips)
  const exhG = new THREE.Group();
  exhG.position.set(leftX + 0.18, 1.38, 0.05);
  [-0.45, 0.45].forEach((ez) => {
    const muff = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.48, 14), brushedMetalMat);
    muff.rotation.x = Math.PI / 2;
    muff.position.set(0, 0, ez);
    exhG.add(muff);
    // Burnt-blue titanium tips
    [-0.06, 0.06].forEach((ty) => {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.18, 12, 1, true), burntTiMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(0.04, ty, ez + (ez > 0 ? 0.32 : -0.32));
      exhG.add(tip);
    });
  });
  const midPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.85, 10), brushedMetalMat);
  midPipe.rotation.x = Math.PI / 2;
  exhG.add(midPipe);
  group.add(exhG);

  // Rolling 3-Tier Metal Service Cart (X = -7.85, Z = -0.75)
  const cartG = new THREE.Group();
  cartG.position.set(leftX + 1.12, 0, -0.75);
  cartG.rotation.y = 0.24;
  [
    [-0.36, -0.22], [0.36, -0.22], [-0.36, 0.22], [0.36, 0.22]
  ].forEach(([cx, cz]) => {
    addBox(cartG, 0.03, 0.82, 0.03, darkSteelMat, cx, 0.45, cz);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 8), rubberMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(cx, 0.04, cz);
    cartG.add(w);
  });
  [0.18, 0.50, 0.82].forEach((cy) => {
    addBox(cartG, 0.78, 0.045, 0.48, crimsonToolMat, 0, cy, 0);
  });
  // Oil filter, rag & wrench tray on top tier
  addBox(cartG, 0.28, 0.025, 0.18, gunmetalMat, -0.16, 0.855, 0);
  const oilFilter = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.11, 12), cobaltToolMat);
  oilFilter.position.set(0.18, 0.895, -0.06);
  cartG.add(oilFilter);
  addBox(cartG, 0.18, 0.015, 0.16, ragMat, 0.16, 0.85, 0.10, 0, 0.4, 0);
  group.add(cartG);

  // Low-profile Mechanic Creeper parked near left wall (X = -7.95, Z = +0.85)
  const creeperG = new THREE.Group();
  creeperG.position.set(leftX + 1.05, 0.055, 0.85);
  creeperG.rotation.y = 0.12;
  addBox(creeperG, 0.46, 0.035, 1.02, crimsonToolMat, 0, 0, 0);
  addBox(creeperG, 0.34, 0.045, 0.18, rubberMat, 0, 0.03, -0.36); // Headrest pad
  group.add(creeperG);

  // Bay C (Z = +4.1): Glowing OBD-II Diagnostic Stand + Wall Hose Reel + Red Fire Extinguisher
  const obdG = new THREE.Group();
  obdG.position.set(leftX + 1.15, 0, 3.65);
  obdG.rotation.y = 1.05;
  addBox(obdG, 0.50, 0.04, 0.46, darkSteelMat, 0, 0.08, 0);
  addBox(obdG, 0.055, 1.06, 0.055, gunmetalMat, 0, 0.62, -0.08);
  addBox(obdG, 0.46, 0.03, 0.32, darkSteelMat, 0, 0.96, 0.02);
  // Tilted monitor housing + glowing telemetry screen
  addBox(obdG, 0.48, 0.34, 0.04, darkSteelMat, 0, 1.24, -0.04, -0.22, 0, 0);
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.28),
    new THREE.MeshBasicMaterial({ map: createObdScreenTexture() })
  );
  screenMesh.position.set(0, 1.24, -0.015);
  screenMesh.rotation.x = -0.22;
  obdG.add(screenMesh);
  group.add(obdG);

  // Wall-mounted Retractable Air-Hose Reel
  const reelG = new THREE.Group();
  reelG.position.set(leftX + 0.18, 1.62, 4.75);
  const reelDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 16), crimsonToolMat);
  reelDrum.rotation.z = Math.PI / 2;
  reelG.add(reelDrum);
  const reelHose = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 16), hazardYellowMat);
  reelHose.rotation.y = Math.PI / 2;
  reelG.add(reelHose);
  group.add(reelG);

  // Workshop Fire Extinguisher mounted near front-left pillar
  const extG = new THREE.Group();
  extG.position.set(leftX + 0.16, 1.12, 5.55);
  const extTank = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.48, 14), crimsonToolMat);
  extG.add(extTank);
  const extValve = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.08, 10), darkSteelMat);
  extValve.position.y = 0.28;
  extG.add(extValve);
  const extNozzle = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.14, 10), rubberMat);
  extNozzle.position.set(0.08, 0.12, 0.04);
  extNozzle.rotation.z = 0.25;
  extG.add(extNozzle);
  group.add(extG);

  // ---------- 10. Right Wall Bays (X = +9): V8 Engine on Stand, Shop Locker, Tire Stack, Carbon Wing & Fuel ----------
  const rightX = W / 2;

  // Bay A (Z = -4.2): Sculpted V8 / BiTurbo Engine Block on Rolling Engine Stand
  const engG = new THREE.Group();
  engG.position.set(rightX - 1.25, 0, -4.15);
  engG.rotation.y = -1.15;
  // Rolling steel H-frame engine stand
  addBox(engG, 0.07, 0.07, 0.96, crimsonToolMat, 0, 0.09, 0);
  addBox(engG, 0.82, 0.07, 0.07, crimsonToolMat, 0, 0.09, 0.44);
  addBox(engG, 0.62, 0.07, 0.07, crimsonToolMat, 0, 0.09, -0.44);
  addBox(engG, 0.08, 0.92, 0.08, crimsonToolMat, 0, 0.54, -0.36, 0.14, 0, 0);
  addBox(engG, 0.09, 0.09, 0.26, darkSteelMat, 0, 0.94, -0.22);
  // V-Block, dual crimson valve covers, aluminum intake plenum & front serpentine pulleys
  const blockG = new THREE.Group();
  blockG.position.set(0, 0.96, 0.12);
  addBox(blockG, 0.36, 0.32, 0.56, brushedMetalMat, 0, 0, 0);
  // Left & right V cylinder banks + crimson valve covers
  [-1, 1].forEach((s) => {
    addBox(blockG, 0.18, 0.22, 0.52, gunmetalMat, s * 0.18, 0.14, 0, 0, 0, -s * 0.65);
    addBox(blockG, 0.16, 0.07, 0.50, crimsonToolMat, s * 0.24, 0.24, 0, 0, 0, -s * 0.65);
    // Exhaust header runners
    for (let p = 0; p < 4; p++) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8), bronzeMat);
      pipe.rotation.z = s * 0.85;
      pipe.position.set(s * 0.30, 0.06, -0.18 + p * 0.12);
      blockG.add(pipe);
    }
  });
  // Top twin-plenum intake manifold
  addBox(blockG, 0.26, 0.11, 0.44, darkSteelMat, 0, 0.28, 0);
  // Front crank & alternator pulleys
  [
    [0, -0.06, 0.09], [-0.14, 0.08, 0.055], [0.14, 0.08, 0.055]
  ].forEach(([px, py, pr]) => {
    const pul = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, 0.035, 14), chromeMat);
    pul.rotation.x = Math.PI / 2;
    pul.position.set(px, py, 0.30);
    blockG.add(pul);
  });
  engG.add(blockG);
  group.add(engG);

  // Bay B (Z = 0.0): Tall Matte-Black Steel Shop Locker + 4-Tire Stack + Wall Carbon Rear Wing
  const lockerG = new THREE.Group();
  lockerG.position.set(rightX - 0.38, 0, -0.82);
  addBox(lockerG, 0.56, 2.04, 1.12, darkSteelMat, 0, 1.02, 0);
  addBox(lockerG, 0.02, 1.94, 0.015, gunmetalMat, -0.285, 1.02, 0); // Center door seam
  [-0.08, 0.08].forEach((hz) => {
    addBox(lockerG, 0.03, 0.18, 0.025, chromeMat, -0.295, 1.06, hz);
  });
  group.add(lockerG);

  // Stack of 4 wide performance tires next to locker
  for (let i = 0; i < 4; i++) {
    buildTire(group, rightX - 0.72, 0.13 + i * 0.258, 0.85, Math.PI / 2, 0, i * 0.4, i === 3 ? chromeMat : null);
  }

  // Wall-mounted Carbon-Style GT Rear Wing above Bay B
  const wingG = new THREE.Group();
  wingG.position.set(rightX - 0.24, 2.48, 0.22);
  addBox(wingG, 0.32, 0.035, 1.72, darkSteelMat, 0, 0, 0, 0, 0, 0.12);
  [-0.86, 0.86].forEach((ez) => {
    addBox(wingG, 0.38, 0.24, 0.025, crimsonToolMat, 0, 0.01, ez);
  });
  [-0.38, 0.38].forEach((sz) => {
    addBox(wingG, 0.24, 0.04, 0.03, brushedMetalMat, 0.12, -0.08, sz);
  });
  group.add(wingG);

  // Bay C (Z = +4.1): Battery Charger / Jump-Starter Cart + 2 Red Racing Jerry Cans
  const chgG = new THREE.Group();
  chgG.position.set(rightX - 0.88, 0, 3.45);
  chgG.rotation.y = -0.55;
  addBox(chgG, 0.42, 0.62, 0.34, crimsonToolMat, 0, 0.39, 0);
  addBox(chgG, 0.36, 0.18, 0.02, darkSteelMat, 0, 0.56, 0.175); // Control face
  addBox(chgG, 0.03, 0.36, 0.03, chromeMat, -0.18, 0.84, -0.14);
  addBox(chgG, 0.03, 0.36, 0.03, chromeMat, 0.18, 0.84, -0.14);
  addBox(chgG, 0.39, 0.03, 0.03, rubberMat, 0, 1.02, -0.14);
  [-0.22, 0.22].forEach((wx) => {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.045, 12), rubberMat);
    wh.rotation.z = Math.PI / 2;
    wh.position.set(wx, 0.10, -0.12);
    chgG.add(wh);
  });
  group.add(chgG);

  // 2 Red Racing Fuel Jerry Cans
  [4.55, 5.02].forEach((jz, idx) => {
    const jG = new THREE.Group();
    jG.position.set(rightX - 0.56, 0, jz);
    jG.rotation.y = -0.25 + idx * 0.42;
    addBox(jG, 0.34, 0.46, 0.18, crimsonToolMat, 0, 0.23, 0);
    addBox(jG, 0.22, 0.04, 0.05, crimsonToolMat, 0, 0.49, 0);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.09, 8), hazardYellowMat);
    spout.position.set(0.11, 0.49, 0);
    spout.rotation.z = -0.35;
    jG.add(spout);
    group.add(jG);
  });

  // ---------- 11. Front Wall Flanks (Z = +9.5, flanking glass roll-up door — visible in Rear view!) ----------
  const frontZ = D / 2;
  // Left flank: 3-tire stack
  for (let i = 0; i < 3; i++) {
    buildTire(group, -6.1, 0.13 + i * 0.258, frontZ - 0.78, Math.PI / 2, 0, i * 0.3, i === 2 ? brushedMetalMat : null);
  }
  // Right flank: Wet/Dry Shop Vac + Leaning Aluminum Intercooler
  const vacG = new THREE.Group();
  vacG.position.set(5.45, 0, frontZ - 0.85);
  const vacDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.48, 16), crimsonToolMat);
  vacDrum.position.y = 0.30;
  vacG.add(vacDrum);
  const vacLid = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.16, 16), darkSteelMat);
  vacLid.position.y = 0.62;
  vacG.add(vacLid);
  group.add(vacG);

  const icG = new THREE.Group();
  icG.position.set(6.75, 0.22, frontZ - 0.36);
  icG.rotation.x = -0.22;
  icG.rotation.y = -0.15;
  const icCore = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.38, 0.11),
    new THREE.MeshStandardMaterial({
      map: createIntercoolerTexture(),
      roughness: 0.34,
      metalness: 0.82
    })
  );
  icG.add(icCore);
  [-0.51, 0.51].forEach((ex) => {
    addBox(icG, 0.12, 0.36, 0.12, chromeMat, ex, 0, 0);
    const outlet = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.14, 10), chromeMat);
    outlet.rotation.z = Math.PI / 2;
    outlet.position.set(ex + Math.sign(ex) * 0.09, -0.06, 0);
    icG.add(outlet);
  });
  group.add(icG);

  // ---------- 12. Active Floor Bay Gear (Low-profile, outside bay/door arcs & camera paths) ----------
  // Low-profile Red/Black Hydraulic Racing Floor Jack (X = +3.25, Z = -1.65)
  const jackG = new THREE.Group();
  jackG.position.set(3.25, 0, -1.65);
  jackG.rotation.y = -0.78;
  // Side chassis plates
  [-0.14, 0.14].forEach((jx) => {
    addBox(jackG, 0.032, 0.11, 0.68, crimsonToolMat, jx, 0.085, 0);
  });
  addBox(jackG, 0.28, 0.06, 0.44, darkSteelMat, 0, 0.065, -0.06);
  // Lifting arm + steel saddle
  addBox(jackG, 0.12, 0.055, 0.46, gunmetalMat, 0, 0.135, 0.04, -0.12, 0, 0);
  const saddle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.03, 12), rubberMat);
  saddle.position.set(0, 0.175, 0.24);
  jackG.add(saddle);
  // Wide front steel roller + rear swivel wheels
  const fRoller = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.28, 12), brushedMetalMat);
  fRoller.rotation.z = Math.PI / 2;
  fRoller.position.set(0, 0.042, 0.29);
  jackG.add(fRoller);
  [-0.13, 0.13].forEach((wx) => {
    const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 10), brushedMetalMat);
    rw.rotation.z = Math.PI / 2;
    rw.position.set(wx, 0.036, -0.28);
    jackG.add(rw);
  });
  // Long angled chrome pump handle with foam bumper pad
  const jHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.08, 8), chromeMat);
  jHandle.position.set(0, 0.56, -0.62);
  jHandle.rotation.x = 0.62;
  jackG.add(jHandle);
  const jPad = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.24, 8), rubberMat);
  jPad.position.set(0, 0.34, -0.46);
  jPad.rotation.x = 0.62;
  jackG.add(jPad);
  group.add(jackG);

  // Pair of Ratcheting Steel Jack Stands (X = +3.55, Z = -0.65 & -0.20)
  [
    [3.55, -0.65, 0.2],
    [3.68, -0.18, 0.85]
  ].forEach(([sx, sz, srot]) => {
    const standG = new THREE.Group();
    standG.position.set(sx, 0, sz);
    standG.rotation.y = srot;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.145, 0.28, 4), crimsonToolMat);
    base.position.y = 0.14;
    standG.add(base);
    addBox(standG, 0.04, 0.14, 0.04, gunmetalMat, 0, 0.31, 0);
    addBox(standG, 0.11, 0.028, 0.055, darkSteelMat, 0, 0.38, 0);
    group.add(standG);
  });

  // Black Oil Drain Catch Pan + Red Funnel + Shop Rag (X = +3.32, Z = +1.68)
  const panG = new THREE.Group();
  panG.position.set(3.32, 0, 1.68);
  const panRim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.11, 18), darkSteelMat);
  panRim.position.y = 0.055;
  panG.add(panRim);
  const oilPool = new THREE.Mesh(
    new THREE.CircleGeometry(0.24, 16),
    new THREE.MeshStandardMaterial({ color: '#090705', roughness: 0.06, metalness: 0.45 })
  );
  oilPool.rotation.x = -Math.PI / 2;
  oilPool.position.y = 0.112;
  panG.add(oilPool);
  const funnel = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.15, 12, 1, true), crimsonToolMat);
  funnel.rotation.x = Math.PI;
  funnel.position.set(0.18, 0.14, 0.18);
  funnel.rotation.z = 0.45;
  panG.add(funnel);
  group.add(panG);

  // Pair of Rubber Wheel Chocks + Cordless Impact Wrench (Front-left service corner)
  [
    [-3.28, 1.92, 0.45],
    [-3.48, 2.22, 0.92]
  ].forEach(([cx, cz, crot]) => {
    const chock = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.11, 0.16, 3), rubberMat);
    chock.rotation.z = Math.PI / 2;
    chock.rotation.y = crot;
    chock.position.set(cx, 0.065, cz);
    group.add(chock);
  });
  // Cordless Impact Wrench resting beside chocks
  const impG = new THREE.Group();
  impG.position.set(-3.12, 0.04, 1.56);
  impG.rotation.y = 0.65;
  impG.rotation.z = Math.PI / 2;
  addBox(impG, 0.06, 0.14, 0.065, crimsonToolMat, 0, 0.10, 0); // Barrel
  addBox(impG, 0.045, 0.14, 0.045, rubberMat, 0, 0.02, -0.05, 0.3, 0, 0); // Grip
  addBox(impG, 0.07, 0.055, 0.10, darkSteelMat, 0, -0.06, -0.07); // Battery pack
  const anvil = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.07, 10), chromeMat);
  anvil.position.set(0, 0.19, 0);
  impG.add(anvil);
  group.add(impG);

  // ---------- 13. Exposed Ceiling Steel Beams + Suspended Supercar-Bay LED Frames ----------
  const beamZs = [-7.2, -3.6, 0, 3.6, 7.2];
  beamZs.forEach((bz) => {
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

  return { group };
}
