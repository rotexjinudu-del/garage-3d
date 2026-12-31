import * as THREE from 'three';

export const NIGERIAN_STATES = [
  { name: 'LAGOS', slogan: 'CENTRE OF EXCELLENCE', codes: ['LSR', 'KJA', 'EKY', 'APP', 'AAA', 'FST', 'LSD', 'GGE', 'IKJ'] },
  { name: 'FCT ABUJA', slogan: 'CENTRE OF UNITY', codes: ['ABJ', 'ABC', 'GWA', 'KWL', 'BWR', 'KUJ'] },
  { name: 'OGUN', slogan: 'GATEWAY STATE', codes: ['ABK', 'SGM', 'TTN', 'JGB', 'LAR'] },
  { name: 'RIVERS', slogan: 'TREASURE BASE OF THE NATION', codes: ['PHC', 'OBK', 'ELE', 'BNG', 'DEG'] },
  { name: 'OYO', slogan: 'PACE SETTER', codes: ['BDJ', 'IBZ', 'LUY', 'OYO', 'EGB'] },
  { name: 'KANO', slogan: 'CENTRE OF COMMERCE', codes: ['KMC', 'NSR', 'FGE', 'TRN', 'GWL'] },
  { name: 'ENUGU', slogan: 'COAL CITY STATE', codes: ['ENU', 'NSK', 'AWG', 'UDD', 'NKN'] },
  { name: 'ANAMBRA', slogan: 'LIGHT OF THE NATION', codes: ['AWK', 'NSH', 'NNE', 'AGU', 'IDM'] },
  { name: 'DELTA', slogan: 'THE BIG HEART', codes: ['ASB', 'WWR', 'SAP', 'UGH', 'KKA'] },
  { name: 'EDO', slogan: 'HEARTBEAT OF THE NATION', codes: ['BEN', 'EGP', 'AUC', 'UBJ', 'KPK'] },
  { name: 'KADUNA', slogan: 'CENTRE OF LEARNING', codes: ['KAD', 'ZAR', 'KAF', 'MKA', 'SBN'] },
  { name: 'ABIA', slogan: "GOD'S OWN STATE", codes: ['UMU', 'ABA', 'OHA', 'BNE'] },
  { name: 'ADAMAWA', slogan: 'LAND OF BEAUTY', codes: ['YLA', 'MUB', 'NUM', 'GNY'] },
  { name: 'AKWA IBOM', slogan: 'LAND OF PROMISE', codes: ['UYO', 'EKT', 'IKT', 'ORN'] },
  { name: 'BAUCHI', slogan: 'PEARL OF TOURISM', codes: ['BAU', 'AZR', 'KAT', 'MIS'] },
  { name: 'BAYELSA', slogan: 'GLORY OF ALL LANDS', codes: ['YEN', 'BRS', 'SGB', 'OGB'] },
  { name: 'BENUE', slogan: 'FOOD BASKET OF THE NATION', codes: ['MKD', 'GBK', 'OTK', 'KTA'] },
  { name: 'BORNO', slogan: 'HOME OF PEACE', codes: ['MGR', 'BIU', 'BMA', 'GWO'] },
  { name: 'CROSS RIVER', slogan: "THE PEOPLE'S PARADISE", codes: ['CAL', 'IKM', 'OGJ', 'OBD'] },
  { name: 'EBONYI', slogan: 'SALT OF THE NATION', codes: ['ABK', 'AFK', 'IZZ', 'OHZ'] },
  { name: 'EKITI', slogan: 'LAND OF HONOUR', codes: ['ADK', 'KER', 'YEK', 'MUE'] },
  { name: 'GOMBE', slogan: 'JEWEL IN THE SAVANNAH', codes: ['GME', 'BLR', 'KLT', 'DKU'] },
  { name: 'IMO', slogan: 'EASTERN HEARTLAND', codes: ['WER', 'ORL', 'KGE', 'MBA'] },
  { name: 'JIGAWA', slogan: 'THE NEW WORLD', codes: ['DTS', 'HDJ', 'KZR', 'GML'] },
  { name: 'KATSINA', slogan: 'HOME OF HOSPITALITY', codes: ['KTN', 'FNT', 'DRA', 'MLF'] },
  { name: 'KEBBI', slogan: 'LAND OF EQUITY', codes: ['BRK', 'ARG', 'YUR', 'ZUR'] },
  { name: 'KOGI', slogan: 'THE CONFLUENCE STATE', codes: ['LKJ', 'KBB', 'OKE', 'IDH'] },
  { name: 'KWARA', slogan: 'STATE OF HARMONY', codes: ['ILR', 'FFA', 'LMU', 'PTG'] },
  { name: 'NASARAWA', slogan: 'HOME OF SOLID MINERALS', codes: ['LFA', 'KFF', 'AKW', 'NSR'] },
  { name: 'NIGER', slogan: 'THE POWER STATE', codes: ['MNA', 'SUL', 'BDA', 'KNT'] },
  { name: 'ONDO', slogan: 'SUNSHINE STATE', codes: ['AKR', 'OND', 'OWO', 'IKR'] },
  { name: 'OSUN', slogan: 'STATE OF THE LIVING SPRING', codes: ['OSG', 'FFE', 'LES', 'EDE'] },
  { name: 'PLATEAU', slogan: 'HOME OF PEACE & TOURISM', codes: ['JOS', 'BKD', 'PKN', 'SHD'] },
  { name: 'SOKOTO', slogan: 'SEAT OF THE CALIPHATE', codes: ['SKK', 'TMB', 'GWD', 'BNG'] },
  { name: 'TARABA', slogan: "NATURE'S GIFT TO THE NATION", codes: ['JAL', 'WKR', 'GMB', 'TKM'] },
  { name: 'YOBE', slogan: 'PRIDE OF THE SAHEL', codes: ['DTR', 'PKM', 'GSH', 'NGR'] },
  { name: 'ZAMFARA', slogan: 'FARMING IS OUR PRIDE', codes: ['GUS', 'KRN', 'TFA', 'ANK'] }
];

export const PLATE_STYLES = [
  { id: 'private', label: 'Private' },
  { id: 'vip', label: 'VIP' },
  { id: 'gov', label: 'Gov' },
  { id: 'stealth', label: 'Stealth' }
];

export function getStateInfo(stateName) {
  const clean = (stateName || 'LAGOS').toUpperCase().trim();
  return NIGERIAN_STATES.find((s) => s.name === clean) || NIGERIAN_STATES[0];
}

export function sanitizePlateText(raw) {
  return (raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9 -]/g, '')
    .replace(/\s{2,}/g, ' ')
    .slice(0, 10);
}

export function generateRandomNigerianPlate(stateName) {
  const st = getStateInfo(stateName);
  const prefix = st.codes[Math.floor(Math.random() * st.codes.length)];
  const num = String(100 + Math.floor(Math.random() * 899));
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const suffix =
    letters[Math.floor(Math.random() * letters.length)] +
    letters[Math.floor(Math.random() * letters.length)];
  return `${prefix}-${num}-${suffix}`;
}

// Draw authentic Nigerian FRSC plate onto any 2:1 canvas
export function drawNigerianPlate(canvas, { text = 'MAHD-01', state = 'LAGOS', style = 'private' }) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const st = getStateInfo(state);
  const displayText = (sanitizePlateText(text) || 'MAHD-01').trim();

  const isStealth = style === 'stealth';
  const isGov = style === 'gov';
  const isVip = style === 'vip';

  ctx.clearRect(0, 0, w, h);

  // Plate base gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (isStealth) {
    bg.addColorStop(0, '#1a1c22');
    bg.addColorStop(0.5, '#111217');
    bg.addColorStop(1, '#090a0d');
  } else if (isVip) {
    bg.addColorStop(0, '#fcfbf7');
    bg.addColorStop(0.5, '#f4f2ea');
    bg.addColorStop(1, '#e6e2d5');
  } else {
    bg.addColorStop(0, '#f9fafb');
    bg.addColorStop(0.55, '#eef1f5');
    bg.addColorStop(1, '#dde2ea');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle brushed sheen
  ctx.fillStyle = isStealth ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.45)';
  ctx.fillRect(0, 0, w, h * 0.42);

  // Outer & inner embossed border
  ctx.strokeStyle = isStealth
    ? '#c8a951'
    : isGov
      ? '#0b6e35'
      : isVip
        ? '#b89438'
        : '#1d3c78';
  ctx.lineWidth = Math.max(4, w * 0.012);
  ctx.strokeRect(w * 0.022, h * 0.044, w * 0.956, h * 0.912);

  // Faint Nigeria map silhouette watermark behind the plate number
  ctx.save();
  ctx.translate(w * 0.5, h * 0.58);
  ctx.scale(w / 512, h / 256);
  ctx.beginPath();
  ctx.moveTo(-72, -32);
  ctx.lineTo(-42, -52);
  ctx.lineTo(18, -56);
  ctx.lineTo(66, -42);
  ctx.lineTo(84, -18);
  ctx.lineTo(62, 16);
  ctx.lineTo(44, 48);
  ctx.lineTo(12, 56);
  ctx.lineTo(-14, 46);
  ctx.lineTo(-36, 30);
  ctx.lineTo(-68, 22);
  ctx.lineTo(-80, -4);
  ctx.closePath();
  ctx.fillStyle = isStealth ? 'rgba(200, 169, 81, 0.08)' : 'rgba(18, 128, 66, 0.11)';
  ctx.fill();
  ctx.restore();

  // Nigerian Flag (top-left)
  const fx = w * 0.055;
  const fy = h * 0.105;
  const fw = w * 0.115;
  const fh = h * 0.155;
  ctx.fillStyle = isStealth ? '#196b38' : '#008751';
  ctx.fillRect(fx, fy, fw / 3, fh);
  ctx.fillStyle = isStealth ? '#d4d4d8' : '#ffffff';
  ctx.fillRect(fx + fw / 3, fy, fw / 3, fh);
  ctx.fillStyle = isStealth ? '#196b38' : '#008751';
  ctx.fillRect(fx + (2 * fw) / 3, fy, fw / 3, fh);
  ctx.strokeStyle = isStealth ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(fx, fy, fw, fh);

  // Subtle FRSC emblem seal (top-right)
  const sealX = w * 0.905;
  const sealY = h * 0.185;
  const sealR = h * 0.068;
  ctx.beginPath();
  ctx.arc(sealX, sealY, sealR, 0, Math.PI * 2);
  ctx.strokeStyle = isStealth ? 'rgba(200,169,81,0.55)' : 'rgba(0,135,81,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = `700 ${Math.round(h * 0.045)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isStealth ? 'rgba(200,169,81,0.75)' : 'rgba(0,135,81,0.75)';
  ctx.fillText('NG', sealX, sealY + 1);

  // Mounting bolt dots (top-left/right inner)
  [w * 0.215, w * 0.785].forEach((bx) => {
    ctx.beginPath();
    ctx.arc(bx, h * 0.145, h * 0.024, 0, Math.PI * 2);
    ctx.fillStyle = isStealth ? '#2d3039' : '#b8bec9';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  // State Name (top-center)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isStealth ? '#e5c158' : isGov ? '#007a3d' : '#c4161c';
  ctx.font = `800 ${Math.round(h * 0.125)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText(st.name, w * 0.5, h * 0.17);

  // State Slogan (right underneath state name)
  ctx.fillStyle = isStealth ? 'rgba(244,244,245,0.72)' : '#1e2430';
  ctx.font = `700 ${Math.round(h * 0.056)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText(st.slogan, w * 0.5, h * 0.278);

  // Main Plate Number (embossed automotive lettering)
  const charCount = displayText.length;
  const baseFont = charCount <= 6 ? 0.36 : charCount <= 8 ? 0.31 : 0.265;
  ctx.font = `900 ${Math.round(h * baseFont)}px "Arial Narrow", "Segoe UI", Roboto, sans-serif`;

  const mainColor = isStealth
    ? '#f8fafc'
    : isGov
      ? '#066d34'
      : isVip
        ? '#121b33'
        : '#113075';

  // Subtle emboss highlight + shadow
  ctx.fillStyle = isStealth ? 'rgba(229,193,88,0.28)' : 'rgba(255,255,255,0.75)';
  ctx.fillText(displayText, w * 0.5 - 1.5, h * 0.60 - 1.5, w * 0.86);

  ctx.fillStyle = isStealth ? 'rgba(0,0,0,0.85)' : 'rgba(0,0,0,0.22)';
  ctx.fillText(displayText, w * 0.5 + 2.5, h * 0.60 + 2.5, w * 0.86);

  ctx.fillStyle = mainColor;
  ctx.fillText(displayText, w * 0.5, h * 0.60, w * 0.86);

  // Bottom bar text
  ctx.fillStyle = isStealth ? 'rgba(229,193,88,0.85)' : isGov ? '#066d34' : '#1a2c56';
  ctx.font = `700 ${Math.round(h * 0.052)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText('FEDERAL REPUBLIC OF NIGERIA', w * 0.5, h * 0.875);
}

export class LicensePlateSystem {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 256;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    this.frontMat = new THREE.MeshStandardMaterial({
      map: this.texture,
      roughness: 0.32,
      metalness: 0.25,
      envMapIntensity: 0.9
    });

    this.rearMat = new THREE.MeshStandardMaterial({
      map: this.texture,
      emissiveMap: this.texture,
      emissive: new THREE.Color('#fff5e6'),
      emissiveIntensity: 0,
      roughness: 0.32,
      metalness: 0.25,
      envMapIntensity: 0.9
    });

    this.frameMat = new THREE.MeshStandardMaterial({
      color: '#111318',
      roughness: 0.52,
      metalness: 0.35
    });

    this.frontGroup = null;
    this.rearGroup = null;
    this.lastKey = '';

    this.updatePlate({ text: 'MAHD-01', state: 'LAGOS', style: 'private' });
  }

  buildPlateMesh(faceMat, width = 0.38, height = 0.19) {
    const group = new THREE.Group();

    // Sleek black plastic surround frame that tucks into curved bumpers
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.022, height + 0.02, 0.022),
      this.frameMat
    );
    frame.position.z = -0.01;
    group.add(frame);

    const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), faceMat);
    face.position.z = 0.002;
    group.add(face);

    return group;
  }

  attachToCar(carGroup, model, forwardDir, plateHeights = null) {
    if (this.frontGroup) carGroup.remove(this.frontGroup);
    if (this.rearGroup) carGroup.remove(this.rearGroup);

    model.updateMatrixWorld(true);
    const carBox = new THREE.Box3().setFromObject(model);
    const carSize = carBox.getSize(new THREE.Vector3());
    const halfLen = Math.max(carSize.x, carSize.z) * 0.5;

    // Collect solid exterior body/bumper meshes for flush surface raycasting
    const targetMeshes = [];
    model.traverse((obj) => {
      if (!obj.isMesh) return;
      const full = `${obj.parent?.name || ''} ${obj.name || ''}`.toLowerCase();
      if (/(bumper|body|tailgate|trunk|hood|grille|grill)/i.test(full) && !full.includes('glass')) {
        targetMeshes.push(obj);
      }
    });

    const raycaster = new THREE.Raycaster();
    const backwardDir = forwardDir.clone().negate().normalize();

    const rightDir = new THREE.Vector3(-forwardDir.z, 0, forwardDir.x).normalize();

    const probeSurface = (outwardDir, heights, fallbackDist, clearance = 0.022, checkTop = false) => {
      const inwardDir = outwardDir.clone().negate();
      const probes = [
        [0, 0],
        [-0.11, 0],
        [0.11, 0],
        [0, -0.04],
        ...(checkTop ? [[0, 0.045]] : [])
      ];

      for (const y of heights) {
        let maxReach = -Infinity;
        for (const [lat, dy] of probes) {
          const origin = outwardDir
            .clone()
            .multiplyScalar(4.2)
            .addScaledVector(rightDir, lat);
          origin.y = y + dy;
          raycaster.set(origin, inwardDir);
          const hits = raycaster.intersectObjects(targetMeshes, false);
          if (hits.length > 0) {
            const reach = hits[0].point.dot(outwardDir);
            if (reach > 1.2 && reach > maxReach) maxReach = reach;
          }
        }
        if (Number.isFinite(maxReach)) {
          const pos = outwardDir.clone().multiplyScalar(maxReach + clearance);
          pos.y = y;
          return pos;
        }
      }
      const fallback = outwardDir.clone().multiplyScalar(fallbackDist);
      fallback.y = heights[0];
      return fallback;
    };

    // Front Bumper Plate (true-to-scale Nigerian FRSC dimensions)
    const frontPos = probeSurface(forwardDir, plateHeights?.front || [0.43, 0.38, 0.48], halfLen + 0.01, 0.026, true);
    this.frontGroup = this.buildPlateMesh(this.frontMat, 0.30, 0.15);
    this.frontGroup.position.copy(frontPos);
    this.frontGroup.lookAt(frontPos.clone().add(forwardDir));
    carGroup.add(this.frontGroup);

    // Rear Bumper / Trunk Plate
    const rearPos = probeSurface(backwardDir, plateHeights?.rear || [0.53, 0.58, 0.47], halfLen + 0.01, 0.024, false);
    this.rearGroup = this.buildPlateMesh(this.rearMat, 0.31, 0.155);
    this.rearGroup.position.copy(rearPos);
    this.rearGroup.lookAt(rearPos.clone().add(backwardDir));
    carGroup.add(this.rearGroup);
  }

  updatePlate({ text, state, style }) {
    const cleanText = sanitizePlateText(text) || 'MAHD-01';
    const cleanState = getStateInfo(state).name;
    const cleanStyle = PLATE_STYLES.some((s) => s.id === style) ? style : 'private';
    const key = `${cleanState}|${cleanStyle}|${cleanText}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

    drawNigerianPlate(this.canvas, { text: cleanText, state: cleanState, style: cleanStyle });
    this.texture.needsUpdate = true;
  }

  setLightsLevel(level) {
    // Realistic warm license-plate lamp glow on the rear plate when lights are on
    this.rearMat.emissiveIntensity = level * 0.32;
  }
}
