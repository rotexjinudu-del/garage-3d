import * as THREE from 'three';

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

  // Diffuse: dark sealed concrete with subtle mottling + expansion joints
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

  // Expansion joint grid lines
  dctx.strokeStyle = 'rgba(8, 9, 12, 0.72)';
  dctx.lineWidth = 3;
  dctx.strokeRect(1.5, 1.5, size - 3, size - 3);
  dctx.beginPath();
  dctx.moveTo(size / 2, 0);
  dctx.lineTo(size / 2, size);
  dctx.moveTo(0, size / 2);
  dctx.lineTo(size, size / 2);
  dctx.stroke();

  // Roughness: satin epoxy variation (lighter = rougher, darker = shinier)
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

  // Architectural poured-concrete panel seams
  ctx.strokeStyle = 'rgba(7, 8, 11, 0.72)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, size - 3, size - 3);
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  // Form-tie pinholes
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

export function buildGarage(scene, renderer) {
  const group = new THREE.Group();
  scene.add(group);

  const W = 18;   // X: -9 to +9
  const D = 19;   // Z: -9.5 (back wall) to +9.5 (roll-up garage door)
  const H = 6.2;  // Ceiling height

  const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const { map: floorMap, roughnessMap: floorRough } = createFloorTextures(maxAniso);
  const wallTex = createWallTexture(maxAniso);

  // Materials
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

  const brushedMetalMat = new THREE.MeshStandardMaterial({
    color: '#6e7482',
    roughness: 0.32,
    metalness: 0.88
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

  // ---------- 1. Epoxy Concrete Floor & Bay Markings ----------
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  // Subtle painted parking bay perimeter around the car (3.8m x 6.4m)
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

  // Contact shadow anchored inside garageGroup so it rotates cleanly with car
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

  // Dark baseboards around all 4 walls
  const addBaseboard = (w, h, d, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), darkSteelMat);
    m.position.set(x, y, z);
    group.add(m);
  };
  addBaseboard(0.08, 0.22, D, -W / 2 + 0.04, 0.11, 0);
  addBaseboard(0.08, 0.22, D, W / 2 - 0.04, 0.11, 0);
  addBaseboard(W, 0.22, 0.08, 0, 0.11, -D / 2 + 0.04);

  // ---------- 3. Structural Side Pillars + Vertical LED Accent Strips ----------
  const pillarZs = [-6.2, -2.1, 2.1, 6.2];
  pillarZs.forEach((pz) => {
    [-1, 1].forEach((side) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.46, H, 0.52), pillarMat);
      pillar.position.set(side * (W / 2 - 0.23), H / 2, pz);
      group.add(pillar);

      // Slim vertical recessed LED light strip on inner face of each column
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.025, H - 1.4, 0.05), ledWarmMat);
      led.position.set(side * (W / 2 - 0.47), H / 2 + 0.1, pz);
      group.add(led);
    });
  });

  // Horizontal upper wall cove LED strips along left & right walls
  [-1, 1].forEach((side) => {
    const cove = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, D - 1.2), ledCoolMat);
    cove.position.set(side * (W / 2 - 0.05), H - 0.42, 0);
    group.add(cove);
  });

  // ---------- 4. Front Sectional Roll-Up Glass & Aluminum Garage Door (+Z) ----------
  const doorW = 7.4;
  const doorH = 3.8;
  const doorZ = D / 2 - 0.08;

  // Outer surround frame
  const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.36, 0.22, 0.26), darkSteelMat);
  doorFrameTop.position.set(0, doorH + 0.11, doorZ);
  group.add(doorFrameTop);

  [-1, 1].forEach((side) => {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.18, doorH + 0.22, 0.26), darkSteelMat);
    jamb.position.set(side * (doorW / 2 + 0.09), (doorH + 0.22) / 2, doorZ);
    group.add(jamb);

    // Vertical galvanized door tracks
    const track = new THREE.Mesh(new THREE.BoxGeometry(0.07, H - 0.7, 0.08), brushedMetalMat);
    track.position.set(side * (doorW / 2 + 0.24), (H - 0.7) / 2, doorZ - 0.14);
    group.add(track);
  });

  // Recessed glass backing + aluminum horizontal rails & vertical mullions
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(doorW, doorH), frostedDoorGlassMat);
  doorGlass.position.set(0, doorH / 2, doorZ + 0.02);
  doorGlass.rotation.y = Math.PI;
  group.add(doorGlass);

  const rows = 4;
  for (let r = 0; r <= rows; r++) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(doorW, 0.11, 0.1), darkSteelMat);
    rail.position.set(0, (r / rows) * doorH, doorZ - 0.02);
    group.add(rail);
  }
  const cols = 4;
  for (let c = 1; c < cols; c++) {
    const x = -doorW / 2 + (c / cols) * doorW;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.09, doorH, 0.1), darkSteelMat);
    mullion.position.set(x, doorH / 2, doorZ - 0.02);
    group.add(mullion);
  }

  // ---------- 5. Rear Feature Wall (Slats + Matte Black Workbench) (-Z) ----------
  const backZ = -D / 2;

  // Recessed acoustic vertical slats behind the car
  const slatCount = 34;
  const slatSpan = 7.8;
  for (let i = 0; i < slatCount; i++) {
    const x = -slatSpan / 2 + (i / (slatCount - 1)) * slatSpan;
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.09, H - 1.35, 0.08), slatMat);
    slat.position.set(x, 1.05 + (H - 1.35) / 2, backZ + 0.06);
    group.add(slat);
  }

  // Glowing horizontal LED bar above the slatted feature wall
  const backLed = new THREE.Mesh(new THREE.BoxGeometry(slatSpan + 0.4, 0.055, 0.06), ledWarmMat);
  backLed.position.set(0, H - 0.34, backZ + 0.12);
  group.add(backLed);

  // Low modular matte-black garage cabinet / workbench
  const benchW = 5.6;
  const benchH = 0.92;
  const benchD = 0.68;
  const benchBody = new THREE.Mesh(new THREE.BoxGeometry(benchW, benchH, benchD), darkSteelMat);
  benchBody.position.set(0, benchH / 2, backZ + benchD / 2 + 0.04);
  group.add(benchBody);

  const benchTop = new THREE.Mesh(new THREE.BoxGeometry(benchW + 0.08, 0.055, benchD + 0.06), brushedMetalMat);
  benchTop.position.set(0, benchH + 0.028, backZ + benchD / 2 + 0.05);
  group.add(benchTop);

  // Drawer pulls across the workbench
  for (let d = 0; d < 4; d++) {
    const dx = -benchW / 2 + 0.7 + d * (benchW / 4);
    [0.34, 0.64].forEach((dy) => {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.026, 0.03), brushedMetalMat);
      handle.position.set(dx, dy, backZ + benchD + 0.06);
      group.add(handle);
    });
  }

  // ---------- 6. Exposed Ceiling Steel Beams + Suspended Supercar-Bay LED Frames ----------
  const beamZs = [-7.2, -3.6, 0, 3.6, 7.2];
  beamZs.forEach((bz) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.24, 0.22), darkSteelMat);
    beam.position.set(0, H - 0.12, bz);
    group.add(beam);
  });

  // 3 suspended rectangular LED softbox frames above the car bay
  const frameY = 5.38;
  const frameW = 3.2;
  const frameD = 1.9;
  const tubeT = 0.07;

  [-2.6, 0, 2.6].forEach((fz) => {
    const fGroup = new THREE.Group();
    fGroup.position.set(0, frameY, fz);

    // 4 sides of glowing rectangle + dark upper housing
    const buildBar = (w, d, x, z) => {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), darkSteelMat);
      housing.position.set(x, 0.03, z);
      fGroup.add(housing);

      const diffuser = new THREE.Mesh(new THREE.BoxGeometry(w - 0.01, 0.025, d - 0.01), ledCoolMat);
      diffuser.position.set(x, -0.01, z);
      fGroup.add(diffuser);
    };

    buildBar(frameW, tubeT, 0, frameD / 2);
    buildBar(frameW, tubeT, 0, -frameD / 2);
    buildBar(tubeT, frameD, frameW / 2, 0);
    buildBar(tubeT, frameD, -frameW / 2, 0);

    // Thin suspension rods up to the ceiling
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

  // Soft overhead bay light washing the car and epoxy floor
  const bayLight = new THREE.PointLight('#eef3ff', 14, 22, 1.4);
  bayLight.position.set(0, 4.9, 0);
  group.add(bayLight);

  return { group };
}
