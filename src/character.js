import * as THREE from 'three';

export const DEFAULT_AVATAR = {
  visible: true,
  name: 'Driver',
  build: 'athletic',
  skin: '#6e4229',
  headgear: 'fade',
  top: 'hoodie',
  topColor: '#1b1d24',
  accentColor: '#e11d48',
  bottom: 'cargo',
  bottomColor: '#15171d',
  shoeColor: '#e5e7eb',
  eyewear: 'shades',
  pose: 'relaxed'
};

export const AVATAR_OPTIONS = {
  builds: [
    { id: 'athletic', label: 'Athletic' },
    { id: 'slim', label: 'Slim' },
    { id: 'tall', label: 'Tall' }
  ],
  skins: [
    { id: '#3b2316', label: 'Deep' },
    { id: '#5c3824', label: 'Rich' },
    { id: '#6e4229', label: 'Chestnut' },
    { id: '#9c6844', label: 'Caramel' },
    { id: '#c5926b', label: 'Tan' },
    { id: '#e4baa0', label: 'Fair' }
  ],
  headgears: [
    { id: 'fade', label: 'Fade' },
    { id: 'locs', label: 'Locs' },
    { id: 'bun', label: 'Bun' },
    { id: 'cap', label: 'Cap' },
    { id: 'helmet', label: 'Helmet' },
    { id: 'skull', label: 'maHd Mask' }
  ],
  tops: [
    { id: 'hoodie', label: 'Hoodie' },
    { id: 'varsity', label: 'Varsity' },
    { id: 'suit', label: 'Race Suit' },
    { id: 'tee', label: 'Tee' }
  ],
  bottoms: [
    { id: 'cargo', label: 'Cargo' },
    { id: 'slim', label: 'Slim' },
    { id: 'track', label: 'Track' }
  ],
  eyewear: [
    { id: 'none', label: 'None' },
    { id: 'shades', label: 'Shades' },
    { id: 'visor', label: 'Visor' }
  ],
  poses: [
    { id: 'relaxed', label: 'Relaxed' },
    { id: 'crossed', label: 'Crossed' },
    { id: 'casual', label: 'Hip' },
    { id: 'ready', label: 'Track' }
  ],
  topColors: ['#1b1d24', '#f4f4f5', '#991b1b', '#1d4ed8', '#14532d', '#d97706', '#6d28d9', '#3f3f46'],
  accentColors: ['#e11d48', '#f59e0b', '#22c55e', '#38bdf8', '#f4f4f5', '#a855f7', '#fb7185', '#18181b'],
  bottomColors: ['#15171d', '#27272a', '#1e3a5f', '#3f3a32', '#44403c', '#d4d4d8'],
  shoeColors: ['#e5e7eb', '#18181b', '#dc2626', '#2563eb', '#f59e0b', '#16a34a']
};

function makeContactShadowTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.52)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class ShowroomCharacter {
  constructor(isMobile = false) {
    this.isMobile = isMobile;
    this.config = { ...DEFAULT_AVATAR };
    this.group = new THREE.Group();
    this.group.name = 'ShowroomCharacter';

    this.rigRoot = new THREE.Group();
    this.group.add(this.rigRoot);

    this.shadowTex = makeContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false
    });
    this.contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), shadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.006;
    this.group.add(this.contactShadow);

    this.carCenter = new THREE.Vector3(0, 0.7, 0);
    this.animTime = 0;
    this.parts = {};

    this.rebuild();
  }

  getConfig() {
    return { ...this.config };
  }

  setConfig(partial) {
    this.config = { ...this.config, ...partial };
    this.rebuild();
  }

  randomize() {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    this.setConfig({
      build: pick(AVATAR_OPTIONS.builds).id,
      skin: pick(AVATAR_OPTIONS.skins).id,
      headgear: pick(AVATAR_OPTIONS.headgears).id,
      top: pick(AVATAR_OPTIONS.tops).id,
      topColor: pick(AVATAR_OPTIONS.topColors),
      accentColor: pick(AVATAR_OPTIONS.accentColors),
      bottom: pick(AVATAR_OPTIONS.bottoms).id,
      bottomColor: pick(AVATAR_OPTIONS.bottomColors),
      shoeColor: pick(AVATAR_OPTIONS.shoeColors),
      eyewear: pick(AVATAR_OPTIONS.eyewear).id,
      pose: pick(AVATAR_OPTIONS.poses).id,
      visible: true
    });
    return this.getConfig();
  }

  disposeRig() {
    this.rigRoot.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material?.dispose();
      }
    });
    while (this.rigRoot.children.length > 0) {
      this.rigRoot.remove(this.rigRoot.children[0]);
    }
    this.parts = {};
  }

  rebuild() {
    this.disposeRig();
    const c = this.config;
    this.group.visible = Boolean(c.visible);

    const cast = !this.isMobile;
    const seg = this.isMobile ? 8 : 12;

    // Proportions per build foundation
    const p =
      c.build === 'slim'
        ? { scaleH: 0.955, shoulderW: 0.19, chestW: 0.145, waistW: 0.118, hipW: 0.145, legR: 0.064, armR: 0.043 }
        : c.build === 'tall'
          ? { scaleH: 1.045, shoulderW: 0.215, chestW: 0.16, waistW: 0.132, hipW: 0.145, legR: 0.068, armR: 0.046 }
          : { scaleH: 1.0, shoulderW: 0.225, chestW: 0.172, waistW: 0.14, hipW: 0.15, legR: 0.072, armR: 0.050 };

    const skinMat = new THREE.MeshStandardMaterial({ color: c.skin, roughness: 0.56, metalness: 0.02 });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#141418', roughness: 0.86, metalness: 0.05 });
    const topMat = new THREE.MeshStandardMaterial({
      color: c.topColor,
      roughness: c.top === 'suit' ? 0.36 : 0.78,
      metalness: c.top === 'suit' ? 0.14 : 0.03
    });
    const sleeveMat =
      c.top === 'varsity'
        ? new THREE.MeshStandardMaterial({ color: c.accentColor, roughness: 0.65, metalness: 0.05 })
        : topMat;
    const accentMat = new THREE.MeshStandardMaterial({ color: c.accentColor, roughness: 0.45, metalness: 0.18 });
    const bottomMat = new THREE.MeshStandardMaterial({
      color: c.top === 'suit' ? c.topColor : c.bottomColor,
      roughness: c.top === 'suit' ? 0.38 : 0.82,
      metalness: c.top === 'suit' ? 0.12 : 0.02
    });
    const shoeMat = new THREE.MeshStandardMaterial({ color: c.shoeColor, roughness: 0.42, metalness: 0.08 });
    const soleMat = new THREE.MeshStandardMaterial({ color: '#f3f4f6', roughness: 0.65 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#0c0d11', roughness: 0.22, metalness: 0.65 });
    const boneMat = new THREE.MeshStandardMaterial({ color: '#ece9e1', roughness: 0.38, metalness: 0.06 });

    const mk = (geo, mat) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      return m;
    };

    const bodyRoot = new THREE.Group();
    bodyRoot.scale.set(1, p.scaleH, 1);
    this.rigRoot.add(bodyRoot);

    // Pelvis
    const pelvisGroup = new THREE.Group();
    pelvisGroup.position.y = 0.92;
    bodyRoot.add(pelvisGroup);

    const pelvisMesh = mk(new THREE.CapsuleGeometry(p.hipW * 0.72, 0.06, 6, seg), bottomMat);
    pelvisMesh.rotation.z = Math.PI / 2;
    pelvisMesh.scale.set(1, 1.08, 0.74);
    pelvisGroup.add(pelvisMesh);

    // Legs helper
    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * (p.hipW * 0.62), -0.02, 0);
      pelvisGroup.add(hip);

      const thighR = c.bottom === 'cargo' ? p.legR * 1.14 : c.bottom === 'track' ? p.legR * 1.06 : p.legR;
      const shinR = c.bottom === 'cargo' ? p.legR * 0.96 : c.bottom === 'track' ? p.legR * 0.88 : p.legR * 0.80;

      const thigh = mk(new THREE.CapsuleGeometry(thighR, 0.31, 6, seg), bottomMat);
      thigh.position.y = -0.21;
      hip.add(thigh);

      if (c.bottom === 'cargo') {
        const pocket = mk(new THREE.BoxGeometry(0.032, 0.11, 0.085), bottomMat);
        pocket.position.set(side * (thighR + 0.008), -0.24, 0.01);
        hip.add(pocket);
      } else if (c.bottom === 'track' || c.top === 'suit') {
        const stripe = mk(new THREE.BoxGeometry(0.012, 0.74, 0.026), accentMat);
        stripe.position.set(side * (thighR * 0.95), -0.41, 0);
        hip.add(stripe);
      }

      const shin = mk(new THREE.CapsuleGeometry(shinR, 0.34, 6, seg), bottomMat);
      shin.position.y = -0.60;
      hip.add(shin);

      // Stylized sneaker
      const foot = new THREE.Group();
      foot.position.set(0, -0.84, 0.045);
      hip.add(foot);

      const upper = mk(new THREE.CapsuleGeometry(0.052, 0.11, 6, seg), shoeMat);
      upper.rotation.x = Math.PI / 2;
      upper.scale.set(1.05, 1, 0.84);
      foot.add(upper);

      const sole = mk(new THREE.BoxGeometry(0.115, 0.028, 0.235), soleMat);
      sole.position.set(0, -0.035, 0.005);
      foot.add(sole);

      const heelAccent = mk(new THREE.BoxGeometry(0.118, 0.032, 0.06), accentMat);
      heelAccent.position.set(0, -0.008, -0.075);
      foot.add(heelAccent);

      return hip;
    };

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);

    // Torso
    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.06;
    pelvisGroup.add(torsoGroup);

    const upperTorso = mk(new THREE.CapsuleGeometry(p.chestW * 0.95, 0.26, 6, seg), topMat);
    upperTorso.position.y = 0.28;
    upperTorso.scale.set(1.12, 1, 0.68);
    torsoGroup.add(upperTorso);

    const lowerTorso = mk(new THREE.CylinderGeometry(p.chestW * 0.92, p.waistW * 0.98, 0.22, seg), topMat);
    lowerTorso.position.y = 0.10;
    lowerTorso.scale.set(1.05, 1, 0.68);
    torsoGroup.add(lowerTorso);

    // Top-specific streetwear / motorsport details
    if (c.top === 'hoodie') {
      const hood = mk(new THREE.TorusGeometry(0.11, 0.042, 6, seg, Math.PI * 1.25), topMat);
      hood.position.set(0, 0.45, -0.055);
      hood.rotation.set(Math.PI * 0.62, 0, -Math.PI * 0.12);
      torsoGroup.add(hood);

      const pocket = mk(new THREE.BoxGeometry(p.waistW * 1.45, 0.11, 0.03), topMat);
      pocket.position.set(0, 0.12, 0.108);
      torsoGroup.add(pocket);

      [-0.032, 0.032].forEach((dx) => {
        const stringMesh = mk(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 6), accentMat);
        stringMesh.position.set(dx, 0.36, 0.122);
        torsoGroup.add(stringMesh);
      });
    } else if (c.top === 'varsity') {
      const collar = mk(new THREE.TorusGeometry(0.088, 0.02, 6, seg), accentMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.46, 0);
      torsoGroup.add(collar);

      const hem = mk(new THREE.CylinderGeometry(p.waistW * 1.03, p.waistW * 1.03, 0.038, seg), accentMat);
      hem.position.y = 0.015;
      hem.scale.set(1.05, 1, 0.70);
      torsoGroup.add(hem);

      const placket = mk(new THREE.BoxGeometry(0.024, 0.42, 0.02), accentMat);
      placket.position.set(0, 0.24, 0.118);
      torsoGroup.add(placket);
    } else if (c.top === 'suit') {
      const chestStripe = mk(new THREE.BoxGeometry(p.chestW * 2.02, 0.052, 0.22), accentMat);
      chestStripe.position.set(0, 0.33, 0.015);
      torsoGroup.add(chestStripe);

      const collar = mk(new THREE.CylinderGeometry(0.082, 0.088, 0.055, seg), accentMat);
      collar.position.set(0, 0.47, 0);
      torsoGroup.add(collar);
    } else {
      const badge = mk(new THREE.BoxGeometry(0.075, 0.028, 0.012), accentMat);
      badge.position.set(0.06, 0.34, 0.122);
      torsoGroup.add(badge);
    }

    // Arms helper
    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * (p.shoulderW + 0.012), 0.41, 0);
      torsoGroup.add(shoulder);

      const isShortSleeve = c.top === 'tee';
      const upperArmMat = sleeveMat;
      const forearmMat = isShortSleeve ? skinMat : sleeveMat;

      const cap = mk(new THREE.SphereGeometry(p.armR * 1.18, seg, seg), upperArmMat);
      shoulder.add(cap);

      const upperArm = mk(new THREE.CapsuleGeometry(p.armR * (isShortSleeve ? 1.06 : 1.02), 0.20, 6, seg), upperArmMat);
      upperArm.position.y = -0.14;
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.27, 0);
      shoulder.add(elbow);

      const forearm = mk(new THREE.CapsuleGeometry(p.armR * 0.84, 0.19, 6, seg), forearmMat);
      forearm.position.y = -0.13;
      elbow.add(forearm);

      if (!isShortSleeve) {
        const cuff = mk(new THREE.CylinderGeometry(p.armR * 0.88, p.armR * 0.82, 0.028, seg), accentMat);
        cuff.position.y = -0.235;
        elbow.add(cuff);
      }

      const hand = mk(new THREE.SphereGeometry(p.armR * 0.88, seg, seg), c.top === 'suit' ? darkMat : skinMat);
      hand.position.y = -0.285;
      hand.scale.set(0.85, 1.18, 0.72);
      elbow.add(hand);

      return { shoulder, elbow };
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);

    // Neck & Head
    const neck = mk(new THREE.CylinderGeometry(0.056, 0.064, 0.09, seg), skinMat);
    neck.position.y = 0.50;
    torsoGroup.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.y = 0.62;
    torsoGroup.add(headGroup);

    if (c.headgear === 'helmet') {
      const shellMat = new THREE.MeshStandardMaterial({ color: c.accentColor, roughness: 0.16, metalness: 0.55 });
      const shell = mk(new THREE.SphereGeometry(0.148, 16, 14), shellMat);
      shell.scale.set(0.95, 1.04, 1.08);
      headGroup.add(shell);

      const stripe = mk(new THREE.BoxGeometry(0.042, 0.30, 0.31), topMat);
      stripe.position.set(0, 0.015, -0.005);
      headGroup.add(stripe);

      const visor = mk(new THREE.CylinderGeometry(0.146, 0.144, 0.088, 14, 1, true, -Math.PI * 0.38, Math.PI * 0.76), darkMat);
      visor.position.set(0, 0.01, 0.015);
      headGroup.add(visor);
    } else if (c.headgear === 'skull') {
      // Signature stylized maHd bone skull mask + dark hood wrap
      const cranium = mk(new THREE.SphereGeometry(0.122, 14, 12), boneMat);
      cranium.scale.set(0.92, 1.06, 0.98);
      cranium.position.y = 0.015;
      headGroup.add(cranium);

      const jaw = mk(new THREE.BoxGeometry(0.115, 0.075, 0.11), boneMat);
      jaw.position.set(0, -0.078, 0.025);
      headGroup.add(jaw);

      [-0.042, 0.042].forEach((ex) => {
        const socket = mk(new THREE.SphereGeometry(0.028, 8, 8), darkMat);
        socket.position.set(ex, 0.008, 0.104);
        socket.scale.set(1.0, 0.85, 0.55);
        headGroup.add(socket);
      });

      const nose = mk(new THREE.ConeGeometry(0.014, 0.028, 4), darkMat);
      nose.position.set(0, -0.032, 0.112);
      headGroup.add(nose);

      const cowl = mk(new THREE.SphereGeometry(0.136, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.68), topMat);
      cowl.rotation.x = -0.35;
      cowl.position.set(0, 0.022, -0.018);
      headGroup.add(cowl);
    } else {
      // Sculpted human head
      const head = mk(new THREE.CapsuleGeometry(0.098, 0.068, 8, seg), skinMat);
      head.scale.set(0.94, 1.02, 1.0);
      headGroup.add(head);

      [-0.096, 0.096].forEach((ex) => {
        const ear = mk(new THREE.SphereGeometry(0.022, 6, 6), skinMat);
        ear.position.set(ex, -0.005, -0.005);
        ear.scale.set(0.45, 1.1, 0.75);
        headGroup.add(ear);
      });

      // Subtle brow & eyes
      [-0.036, 0.036].forEach((ex) => {
        const eye = mk(new THREE.SphereGeometry(0.011, 6, 6), darkMat);
        eye.position.set(ex, 0.012, 0.092);
        headGroup.add(eye);
      });

      if (c.headgear === 'fade') {
        const crown = mk(new THREE.SphereGeometry(0.104, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
        crown.position.set(0, 0.032, -0.006);
        crown.scale.set(0.98, 0.82, 1.04);
        headGroup.add(crown);
      } else if (c.headgear === 'locs') {
        const base = mk(new THREE.SphereGeometry(0.106, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
        base.position.set(0, 0.03, -0.008);
        headGroup.add(base);
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 1.4 - Math.PI * 0.7;
          const loc = mk(new THREE.CapsuleGeometry(0.019, 0.12, 4, 6), hairMat);
          loc.position.set(Math.sin(a) * 0.098, 0.02, -Math.cos(a) * 0.092 - 0.015);
          loc.rotation.set(0.28, 0, -Math.sin(a) * 0.22);
          headGroup.add(loc);
        }
      } else if (c.headgear === 'bun') {
        const capHair = mk(new THREE.SphereGeometry(0.105, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
        capHair.position.set(0, 0.026, -0.008);
        headGroup.add(capHair);
        const bun = mk(new THREE.SphereGeometry(0.056, 10, 8), hairMat);
        bun.position.set(0, 0.135, -0.045);
        headGroup.add(bun);
      } else if (c.headgear === 'cap') {
        const capDome = mk(new THREE.SphereGeometry(0.109, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), accentMat);
        capDome.position.set(0, 0.032, -0.004);
        headGroup.add(capDome);
        const brim = mk(new THREE.CylinderGeometry(0.102, 0.108, 0.012, 12, 1, false, -Math.PI * 0.42, Math.PI * 0.84), accentMat);
        brim.position.set(0, 0.048, 0.068);
        brim.rotation.x = 0.14;
        headGroup.add(brim);
      }

      if (c.eyewear === 'shades') {
        const glass = mk(new THREE.BoxGeometry(0.155, 0.036, 0.022), darkMat);
        glass.position.set(0, 0.018, 0.098);
        headGroup.add(glass);
      } else if (c.eyewear === 'visor') {
        const visorMat = new THREE.MeshStandardMaterial({
          color: c.accentColor,
          roughness: 0.1,
          metalness: 0.9,
          emissive: c.accentColor,
          emissiveIntensity: 0.28
        });
        const visor = mk(new THREE.CylinderGeometry(0.106, 0.106, 0.042, 12, 1, true, -Math.PI * 0.36, Math.PI * 0.72), visorMat);
        visor.position.set(0, 0.018, 0.012);
        headGroup.add(visor);
      }
    }

    // Apply Showroom Pose
    if (c.pose === 'crossed') {
      leftLeg.rotation.z = -0.06;
      rightLeg.rotation.z = 0.06;
      leftArm.shoulder.rotation.set(-0.55, 0, 0.36);
      leftArm.elbow.rotation.set(-1.35, 0, -0.75);
      rightArm.shoulder.rotation.set(-0.55, 0, -0.36);
      rightArm.elbow.rotation.set(-1.35, 0, 0.75);
      headGroup.rotation.y = 0.14;
    } else if (c.pose === 'casual') {
      pelvisGroup.rotation.z = 0.04;
      torsoGroup.rotation.z = -0.04;
      leftLeg.rotation.z = -0.10;
      rightLeg.rotation.z = 0.04;
      leftArm.shoulder.rotation.set(-0.18, 0, -0.58);
      leftArm.elbow.rotation.set(-0.25, 0, 1.05);
      rightArm.shoulder.rotation.set(0.08, 0, 0.12);
      rightArm.elbow.rotation.set(-0.22, 0, 0);
      headGroup.rotation.y = -0.12;
    } else if (c.pose === 'ready') {
      leftLeg.rotation.set(0.12, 0, -0.09);
      rightLeg.rotation.set(-0.12, 0, 0.09);
      torsoGroup.rotation.x = 0.07;
      leftArm.shoulder.rotation.set(-0.42, 0, -0.18);
      leftArm.elbow.rotation.set(-0.82, 0, 0.18);
      rightArm.shoulder.rotation.set(-0.85, 0, 0.22);
      rightArm.elbow.rotation.set(-1.12, 0, -0.2);
    } else {
      // Relaxed showroom stance
      leftLeg.rotation.z = -0.055;
      rightLeg.rotation.z = 0.055;
      leftArm.shoulder.rotation.set(0.05, 0, -0.11);
      leftArm.elbow.rotation.set(-0.18, 0, 0.06);
      rightArm.shoulder.rotation.set(-0.04, 0, 0.11);
      rightArm.elbow.rotation.set(-0.16, 0, -0.06);
    }

    this.parts = {
      torsoGroup,
      headGroup,
      baseHeadY: headGroup.rotation.y
    };
  }

  positionForCar(carBox, forwardDir, rightDir) {
    if (!carBox || carBox.isEmpty()) return;
    const size = carBox.getSize(new THREE.Vector3());
    const center = carBox.getCenter(new THREE.Vector3());
    this.carCenter.copy(center);

    const halfLen = Math.max(size.x, size.z) * 0.5;
    const halfWidth = Math.min(size.x, size.z) * 0.5;

    // Front-left 3/4 stance: clear of Panamera/W206 swing doors AND Pagani butterfly doors
    const pos = center
      .clone()
      .addScaledVector(forwardDir, halfLen * 0.44)
      .addScaledVector(rightDir, -(halfWidth + 0.88));
    pos.y = 0;

    this.group.position.copy(pos);

    // Face out toward the hero 3/4 camera angle
    const lookTarget = pos
      .clone()
      .addScaledVector(forwardDir, 1.45)
      .addScaledVector(rightDir, -0.95);
    lookTarget.y = 0;
    this.group.lookAt(lookTarget);
  }

  update(dt, camera) {
    if (!this.config.visible) {
      this.group.visible = false;
      return;
    }

    // Auto-hide during Interior cabin camera so avatar never blocks the view
    if (camera) {
      const dist = camera.position.distanceTo(this.carCenter);
      this.group.visible = dist > 2.05;
    } else {
      this.group.visible = true;
    }

    if (!this.group.visible) return;

    this.animTime += Math.min(0.05, dt || 0.016);
    if (this.parts.torsoGroup) {
      const breath = Math.sin(this.animTime * 1.9);
      this.parts.torsoGroup.scale.y = 1 + breath * 0.009;
    }
    if (this.parts.headGroup) {
      this.parts.headGroup.rotation.y = this.parts.baseHeadY + Math.sin(this.animTime * 0.7) * 0.08;
    }
  }
}
