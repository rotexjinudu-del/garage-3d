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
    this.showFront = true;
    this.showRear = true;
    this.lastKey = '';
    this.mountCache = new Map();
    this.pendingAttach = null;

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

  disposeGroup(group, carGroup) {
    if (!group) return;
    carGroup.remove(group);
    group.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') {
        obj.geometry.dispose();
      }
    });
  }

  attachToCar(carGroup, model, forwardDir, plateHeights = null, cacheKey = null, precomputedBox = null) {
    this.disposeGroup(this.frontGroup, carGroup);
    this.disposeGroup(this.rearGroup, carGroup);
    this.frontGroup = null;
    this.rearGroup = null;
    this.pendingAttach = null;

    if (!this.showFront && !this.showRear) {
      this.pendingAttach = {
        carGroup,
        model,
        forwardDir: forwardDir.clone(),
        plateHeights,
        cacheKey,
        precomputedBox
      };
      console.info(`[Plate Auto] deferred (${cacheKey || 'car'} is set to No Plate)`);
      return;
    }

    const backwardDir = forwardDir.clone().negate().normalize();
    const rightDir = new THREE.Vector3(-forwardDir.z, 0, forwardDir.x).normalize();

    const mountGroups = (frontPos, rearPos) => {
      this.frontGroup = this.buildPlateMesh(this.frontMat, 0.30, 0.15);
      this.frontGroup.position.copy(frontPos);
      this.frontGroup.lookAt(frontPos.clone().add(forwardDir));
      this.frontGroup.visible = this.showFront;
      carGroup.add(this.frontGroup);

      this.rearGroup = this.buildPlateMesh(this.rearMat, 0.31, 0.155);
      this.rearGroup.position.copy(rearPos);
      this.rearGroup.lookAt(rearPos.clone().add(backwardDir));
      this.rearGroup.visible = this.showRear;
      carGroup.add(this.rearGroup);
    };

    const scanT0 = performance.now();
    const plateNodeRe = /(license.?plate|licence.?plate|num.?plate|number.?plate|reg.?plate|(?:^|[_\-\s])plate(?:[_\-\s]?(?:f|r|front|rear|\d+))?(?:$|[_\-\s.]))/i;
    const plateRejectRe = /(signal|stalk|skid|kick|scuff|step|sill|name|back|base|floor|pedal|brake|caliper|disc|clutch|wheel|tire|tyre|glass|window|light|lamp|gauge|dash|interior|seat|door|mirror|emblem|badge|logo)/i;

    // Fast path: reuse cached mount coordinates on repeat car swaps (0 raycasts)
    if (cacheKey && this.mountCache.has(cacheKey)) {
      const cached = this.mountCache.get(cacheKey);
      if (cached.hideNative) {
        model.traverse((obj) => {
          if (!obj.isMesh) return;
          const full = `${obj.parent?.name || ''} ${obj.name || ''}`.toLowerCase();
          if (plateNodeRe.test(full) && !plateRejectRe.test(full)) obj.visible = false;
        });
      }
      mountGroups(cached.frontPos, cached.rearPos);
      console.info(`[Plate Auto] cache-hit (${cacheKey}) in ${Math.round(performance.now() - scanT0)}ms`);
      return;
    }

    const carBox = precomputedBox || new THREE.Box3().setFromObject(model);
    const carSize = carBox.getSize(new THREE.Vector3());
    const carCenter = carBox.getCenter(new THREE.Vector3());
    const carH = Math.max(0.8, carSize.y);
    const minY = carBox.min.y;
    const halfLen = Math.max(carSize.x, carSize.z) * 0.5;

    const ignoreMeshRe = /(glass|window|windshield|windscreen|light|lamp|headlight|taillight|signal|stalk|mirror|wheel|tire|tyre|rim|hub|brake|caliper|disc|rotor|seat|dash|steer|interior|cabin|carpet|pedal|gauge|screen|needle|exhaust|muffler|pipe|shadow|plane|floor|ground|collider|dummy)/i;
    const avoidSurfaceRe = /(badge|emblem|logo|star|crest|grill|grille|mesh|vent|intake|diffuser|splitter|lip|spoiler|wing)/i;
    const preferredBodyRe = /(bumper|body|trunk|tailgate|boot|hood|bonnet|chassis|shell|fascia|fender|quarter)/i;

    const exteriorMeshes = [];
    const frontTargets = [];
    const rearTargets = [];
    const frontBumperBox = new THREE.Box3();
    const rearBumperBox = new THREE.Box3();
    const bodyBox = new THREE.Box3();
    const nativeFront = [];
    const nativeRear = [];

    const tmpCorner = new THREE.Vector3();
    const getFastWorldBox = (obj) => {
      if (obj.isSkinnedMesh && obj.boundingBox) {
        return obj.boundingBox.clone().applyMatrix4(obj.matrixWorld);
      }
      if (obj.geometry) {
        if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
        if (obj.geometry.boundingBox) {
          return obj.geometry.boundingBox.clone().applyMatrix4(obj.matrixWorld);
        }
      }
      return null;
    };

    const projectBoxExtents = (box) => {
      let minFwd = Infinity;
      let maxFwd = -Infinity;
      let minLat = Infinity;
      let maxLat = -Infinity;
      const xs = [box.min.x, box.max.x];
      const ys = [box.min.y, box.max.y];
      const zs = [box.min.z, box.max.z];
      for (let ix = 0; ix < 2; ix++) {
        for (let iy = 0; iy < 2; iy++) {
          for (let iz = 0; iz < 2; iz++) {
            tmpCorner.set(xs[ix], ys[iy], zs[iz]);
            const f = tmpCorner.dot(forwardDir);
            const l = tmpCorner.dot(rightDir);
            if (f < minFwd) minFwd = f;
            if (f > maxFwd) maxFwd = f;
            if (l < minLat) minLat = l;
            if (l > maxLat) maxLat = l;
          }
        }
      }
      return { minFwd, maxFwd, minLat, maxLat };
    };

    model.traverse((obj) => {
      if (!obj.isMesh) return;
      const full = `${obj.parent?.name || ''} ${obj.name || ''}`.toLowerCase();

      // Tier 1: Detect native plate meshes on imported GLBs
      if (plateNodeRe.test(full) && !plateRejectRe.test(full)) {
        const b = getFastWorldBox(obj) || new THREE.Box3().setFromObject(obj);
        if (!b.isEmpty()) {
          const sz = b.getSize(new THREE.Vector3());
          const ctr = b.getCenter(new THREE.Vector3());
          const maxDim = Math.max(sz.x, sz.z);
          const fwdDist = ctr.dot(forwardDir);
          if (maxDim >= 0.18 && maxDim <= 0.68 && sz.y >= 0.07 && sz.y <= 0.34 && Math.abs(fwdDist) > halfLen * 0.55) {
            if (fwdDist > 0) nativeFront.push({ obj, box: b });
            else nativeRear.push({ obj, box: b });
            return;
          }
        }
      }

      const matTag = (Array.isArray(obj.material)
        ? obj.material.map((m) => m?.name || '').join(' ')
        : obj.material?.name || ''
      ).toLowerCase();
      if (ignoreMeshRe.test(full) || /(glass|lighta|wheel1a|caliper|interior|seat|badge)/i.test(matTag)) return;

      exteriorMeshes.push(obj);
      const b = getFastWorldBox(obj);
      if (b && !b.isEmpty()) {
        const ext = projectBoxExtents(b);
        const overlapsCenter = ext.minLat <= 0.45 && ext.maxLat >= -0.45;
        if (overlapsCenter && ext.maxFwd > halfLen * 0.40) frontTargets.push(obj);
        if (overlapsCenter && ext.minFwd < -halfLen * 0.40) rearTargets.push(obj);

        if (/bumper_f(?:[^a-z]|$)|bumper_front|front_bumper/i.test(full)) {
          frontBumperBox.union(b);
        } else if (/bumper_r(?:[^a-z]|$)|bumper_rear|rear_bumper/i.test(full)) {
          rearBumperBox.union(b);
        } else if (preferredBodyRe.test(full)) {
          bodyBox.union(b);
        }
      } else {
        frontTargets.push(obj);
        rearTargets.push(obj);
      }
    });

    const fallbackLat = !bodyBox.isEmpty()
      ? bodyBox.getCenter(new THREE.Vector3()).dot(rightDir)
      : carCenter.dot(rightDir);
    const frontLat = !frontBumperBox.isEmpty()
      ? frontBumperBox.getCenter(new THREE.Vector3()).dot(rightDir)
      : fallbackLat;
    const rearLat = !rearBumperBox.isEmpty()
      ? rearBumperBox.getCenter(new THREE.Vector3()).dot(rightDir)
      : fallbackLat;

    const raycaster = new THREE.Raycaster();
    const normalMatrix = new THREE.Matrix3();
    const tmpNormal = new THREE.Vector3();

    const mountFromNative = (entries, outwardDir, clearance) => {
      if (!entries.length) return null;
      const merged = new THREE.Box3();
      entries.forEach(({ obj, box }) => {
        merged.union(box);
        obj.visible = false;
      });
      const ctr = merged.getCenter(new THREE.Vector3());
      const corners = [
        new THREE.Vector3(merged.min.x, merged.min.y, merged.min.z),
        new THREE.Vector3(merged.max.x, merged.min.y, merged.min.z),
        new THREE.Vector3(merged.min.x, merged.max.y, merged.min.z),
        new THREE.Vector3(merged.max.x, merged.max.y, merged.min.z),
        new THREE.Vector3(merged.min.x, merged.min.y, merged.max.z),
        new THREE.Vector3(merged.max.x, merged.min.y, merged.max.z),
        new THREE.Vector3(merged.min.x, merged.max.y, merged.max.z),
        new THREE.Vector3(merged.max.x, merged.max.y, merged.max.z)
      ];
      let maxReach = -Infinity;
      corners.forEach((c) => {
        const r = c.dot(outwardDir);
        if (r > maxReach) maxReach = r;
      });
      const lat = ctr.dot(rightDir);
      const pos = outwardDir.clone().multiplyScalar(maxReach + clearance).addScaledVector(rightDir, lat);
      pos.y = ctr.y;
      return { pos, mode: 'native-mesh' };
    };

    const castProbe = (targets, outwardDir, inwardDir, centerLat, y, lat, dy) => {
      const origin = outwardDir
        .clone()
        .multiplyScalar(halfLen + 2.0)
        .addScaledVector(rightDir, centerLat + lat);
      origin.y = y + dy;
      raycaster.set(origin, inwardDir);
      const hits = raycaster.intersectObjects(targets, false);
      if (!hits.length) return null;
      const h = hits[0];
      const reach = h.point.dot(outwardDir);
      if (reach <= halfLen * 0.55) return null;

      let outDot = 0.85;
      if (h.face) {
        normalMatrix.getNormalMatrix(h.object.matrixWorld);
        tmpNormal.copy(h.face.normal).applyMatrix3(normalMatrix).normalize();
        outDot = Math.abs(tmpNormal.dot(outwardDir));
      }
      const hitName = `${h.object.parent?.name || ''} ${h.object.name || ''}`.toLowerCase();
      const matName = (Array.isArray(h.object.material) ? '' : h.object.material?.name || '').toLowerCase();
      const tag = `${hitName} ${matName}`;
      const avoid = avoidSurfaceRe.test(tag) ? 1 : 0;
      const solid = !avoid && (preferredBodyRe.test(tag) || tag.includes('paint')) ? 1 : 0;
      return { reach, outDot, avoid, solid };
    };

    // Tier 2: Fast 2-stage coarse-to-fine scan (~22 rays per end against corridor meshes only)
    const scanAutoSurface = (outwardDir, isFront, centerLat, clearance, customHeights = null) => {
      const inwardDir = outwardDir.clone().negate();
      const targets = (isFront ? frontTargets : rearTargets).length > 0
        ? (isFront ? frontTargets : rearTargets)
        : exteriorMeshes;

      let heights;
      if (Array.isArray(customHeights) && customHeights.length > 0) {
        heights = customHeights;
      } else {
        const lo = minY + (isFront ? 0.16 : 0.28) * carH;
        const hi = minY + (isFront ? 0.38 : 0.56) * carH;
        const steps = isFront ? 8 : 10;
        heights = [];
        for (let i = 0; i <= steps; i++) {
          heights.push(lo + (hi - lo) * (i / steps));
        }
      }

      // Pass 1 (Coarse): single center ray per height
      const coarse = [];
      for (const y of heights) {
        const cHit = castProbe(targets, outwardDir, inwardDir, centerLat, y, 0, 0);
        if (cHit) coarse.push({ y, cHit });
      }

      if (coarse.length === 0) {
        const fb = outwardDir
          .clone()
          .multiplyScalar(halfLen + 0.015)
          .addScaledVector(rightDir, centerLat);
        fb.y = minY + (isFront ? 0.27 : 0.42) * carH;
        return { pos: fb, mode: 'fallback' };
      }

      const bandMaxReach = Math.max(...coarse.map((c) => c.cHit.reach));
      const idealY = minY + (isFront ? 0.27 : 0.42) * carH;

      let shortlist;
      if (Array.isArray(customHeights) && customHeights.length > 0) {
        shortlist = [coarse[0]];
      } else {
        shortlist = coarse
          .map((c) => {
            const recess = Math.max(0, bandMaxReach - c.cHit.reach);
            const recessPen = isFront ? recess * 4.5 : Math.max(0, recess - 0.18) * 6.0;
            const prelim =
              c.cHit.outDot * 2.5
              - recessPen
              - c.cHit.avoid * 2.0
              + c.cHit.solid * 0.45
              - Math.abs((c.y - idealY) / carH) * 0.35;
            return { ...c, prelim };
          })
          .sort((a, b) => b.prelim - a.prelim)
          .slice(0, 3);
      }

      // Pass 2 (Fine): 4-point cross on only the top 3 heights
      const fineProbes = [
        [-0.12, 0],
        [0.12, 0],
        [0, -0.055],
        [0, 0.055]
      ];

      let best = null;
      let bestScore = -Infinity;
      for (const item of shortlist) {
        const hits = [item.cHit];
        const reaches = [item.cHit.reach];
        for (let i = 0; i < fineProbes.length; i++) {
          const [lat, dy] = fineProbes[i];
          const pHit = castProbe(targets, outwardDir, inwardDir, centerLat, item.y, lat, dy);
          if (pHit) {
            hits.push(pHit);
            reaches[i + 1] = pHit.reach;
          }
        }

        const rC = reaches[0];
        const rL = reaches[1] ?? rC;
        const rR = reaches[2] ?? rC;
        const rB = reaches[3] ?? rC;
        const rT = reaches[4] ?? rC;
        const maxReach = Math.max(...hits.map((h) => h.reach));
        const outDot = hits.reduce((s, h) => s + h.outDot, 0) / hits.length;
        const avoidFrac = hits.reduce((s, h) => s + h.avoid, 0) / hits.length;
        const solidFrac = hits.reduce((s, h) => s + h.solid, 0) / hits.length;
        const recess = Math.max(0, bandMaxReach - rC);
        const recessPenalty = isFront ? recess * 4.5 : Math.max(0, recess - 0.18) * 6.0;

        const score =
          outDot * (isFront ? 2.4 : 2.6)
          - Math.abs(rT - rB) * (isFront ? 14.0 : 15.0)
          - Math.abs(rC - 0.5 * (rL + rR)) * 12.0
          - Math.abs(rL - rR) * 8.0
          - recessPenalty
          - avoidFrac * (isFront ? 2.2 : 2.0)
          + solidFrac * 0.45
          - Math.abs((item.y - idealY) / carH) * 0.35;

        if (!best || score > bestScore) {
          bestScore = score;
          best = { y: item.y, maxReach };
        }
      }

      const pos = outwardDir
        .clone()
        .multiplyScalar(best.maxReach + clearance)
        .addScaledVector(rightDir, centerLat);
      pos.y = best.y;
      return { pos, mode: Array.isArray(customHeights) ? 'override' : 'auto-scan' };
    };

    if (plateHeights?.front) nativeFront.forEach(({ obj }) => { obj.visible = false; });
    if (plateHeights?.rear) nativeRear.forEach(({ obj }) => { obj.visible = false; });
    const frontMount =
      (!plateHeights?.front ? mountFromNative(nativeFront, forwardDir, 0.015) : null) ||
      scanAutoSurface(forwardDir, true, frontLat, 0.016, plateHeights?.front || null);
    const rearMount =
      (!plateHeights?.rear ? mountFromNative(nativeRear, backwardDir, 0.015) : null) ||
      scanAutoSurface(backwardDir, false, rearLat, 0.015, plateHeights?.rear || null);

    mountGroups(frontMount.pos, rearMount.pos);

    if (cacheKey) {
      this.mountCache.set(cacheKey, {
        frontPos: frontMount.pos.clone(),
        rearPos: rearMount.pos.clone(),
        hideNative: nativeFront.length > 0 || nativeRear.length > 0
      });
    }

    console.info(
      `[Plate Auto] front=${frontMount.mode} (y=${frontMount.pos.y.toFixed(2)}m, ${frontTargets.length}m) | rear=${rearMount.mode} (y=${rearMount.pos.y.toFixed(2)}m, ${rearTargets.length}m) in ${Math.round(performance.now() - scanT0)}ms`
    );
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

  setPlacement(mode) {
    const m = mode === 'none' || mode === 'rear' || mode === 'front' ? mode : 'both';
    this.showFront = m === 'both' || m === 'front';
    this.showRear = m === 'both' || m === 'rear';
    if ((this.showFront || this.showRear) && !this.frontGroup && !this.rearGroup && this.pendingAttach) {
      const p = this.pendingAttach;
      this.pendingAttach = null;
      if (p.model && p.model.parent) {
        this.attachToCar(p.carGroup, p.model, p.forwardDir, p.plateHeights, p.cacheKey, p.precomputedBox);
        return;
      }
    }
    if (this.frontGroup) this.frontGroup.visible = this.showFront;
    if (this.rearGroup) this.rearGroup.visible = this.showRear;
  }

  setFrontVisible(visible) {
    this.setPlacement(visible ? 'both' : 'rear');
  }

  setLightsLevel(level) {
    // Realistic warm license-plate lamp glow on the rear plate when lights are on
    this.rearMat.emissiveIntensity = level * 0.32;
  }
}
