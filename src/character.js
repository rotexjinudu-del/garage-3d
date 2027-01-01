import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export const DEFAULT_AVATAR = {
  visible: true,
  name: 'Driver',
  gender: 'male',
  preset: 'default',
  skin: 'original',
  // Face structure (-1 .. +1, all 0 = untouched original mesh)
  noseWidth: 0,
  noseBridge: 0,
  lipFullness: 0,
  cheekbones: 0,
  jawWidth: 0,
  faceWidth: 0,
  // Body structure (all 1.0 = untouched original proportions)
  height: 1.0,
  shoulders: 1.0,
  chest: 1.0,
  waist: 1.0,
  hips: 1.0,
  muscle: 1.0,
  // Hair, outfit & stance
  headgear: 'original',
  hairColor: 'original',
  topColor: 'original',
  bottomColor: 'original',
  shoeColor: 'original',
  accentColor: '#e11d48',
  eyewear: 'none',
  pose: 'relaxed'
};

export const FEATURE_PRESETS = {
  default: {
    label: 'Original',
    skin: 'original',
    noseWidth: 0,
    noseBridge: 0,
    lipFullness: 0,
    cheekbones: 0,
    jawWidth: 0,
    faceWidth: 0,
    headgear: 'original',
    hairColor: 'original'
  },
  afro: {
    label: 'Afro-Centric',
    skin: '#6e4633',
    noseWidth: 0.65,
    noseBridge: -0.45,
    lipFullness: 0.72,
    cheekbones: 0.42,
    jawWidth: 0.22,
    faceWidth: 0.14,
    headgear: 'fade',
    hairColor: '#121114'
  },
  sculpted: {
    label: 'Sculpted',
    skin: '#573628',
    noseWidth: 0.52,
    noseBridge: -0.32,
    lipFullness: 0.60,
    cheekbones: 0.65,
    jawWidth: 0.42,
    faceWidth: 0.10,
    headgear: 'locs',
    hairColor: '#121114'
  },
  balanced: {
    label: 'Warm Brown',
    skin: '#936247',
    noseWidth: 0.25,
    noseBridge: -0.12,
    lipFullness: 0.30,
    cheekbones: 0.20,
    jawWidth: 0.10,
    faceWidth: 0.05,
    headgear: 'original',
    hairColor: 'original'
  }
};

export const AVATAR_OPTIONS = {
  genders: [
    { id: 'male', label: 'Male' },
    { id: 'female', label: 'Female' }
  ],
  // Calibrated sRGB albedos for Three.js ACESFilmic studio lighting (rich depth, never crushed black)
  skins: [
    { id: 'original', label: 'Original Scan' },
    { id: '#4d3024', label: 'Deep Ebony' },
    { id: '#633e2d', label: 'Espresso' },
    { id: '#7a4f39', label: 'Rich Brown' },
    { id: '#936247', label: 'Chestnut' },
    { id: '#b07b5b', label: 'Caramel' },
    { id: '#c99878', label: 'Warm Tan' },
    { id: '#d9b193', label: 'Light Olive' }
  ],
  headgears: [
    { id: 'original', label: 'Original' },
    { id: 'fade', label: 'Buzz Fade' },
    { id: 'hightop', label: 'High-Top' },
    { id: 'afro', label: 'Afro' },
    { id: 'locs', label: 'Locs' },
    { id: 'braids', label: 'Braids' },
    { id: 'cap', label: 'Cap' },
    { id: 'helmet', label: 'Helmet' },
    { id: 'skull', label: 'maHd Mask' }
  ],
  hairColors: ['original', '#111014', '#231915', '#42291c', '#7c4d2b', '#991b1b', '#d4d4d8'],
  outfitColors: ['original', '#15171d', '#f4f4f5', '#991b1b', '#1d4ed8', '#14532d', '#b45309', '#6d28d9'],
  accentColors: ['#e11d48', '#f59e0b', '#22c55e', '#38bdf8', '#f4f4f5', '#a855f7', '#18181b'],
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
  ]
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hexToRgb(hex) {
  const clean = (hex || '#7a4f39').replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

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

    this.modelPivot = new THREE.Group();
    this.group.add(this.modelPivot);

    this.shadowTex = makeContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false
    });
    this.contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.96), shadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.006;
    this.group.add(this.contactShadow);

    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);

    this.carCenter = new THREE.Vector3(0, 0.7, 0);
    this.lastPlacement = null;
    this.animTime = 0;

    this.activeGender = null;
    this.loadToken = 0;
    this.rig = null;
    this.lastAppliedSkin = 'original';

    this.loadGender(this.config.gender);
  }

  getConfig() {
    return { ...this.config };
  }

  setConfig(partial) {
    const prev = this.config;
    this.config = { ...this.config, ...partial };
    this.group.visible = Boolean(this.config.visible);

    const genderChanged = this.config.gender !== prev.gender || !this.activeGender;
    if (genderChanged) {
      this.loadGender(this.config.gender);
      return;
    }
    if (!this.rig) return;

    if (partial.skin !== undefined && partial.skin !== this.lastAppliedSkin) {
      this.applySkinTone();
    }
    if (
      partial.noseWidth !== undefined ||
      partial.noseBridge !== undefined ||
      partial.lipFullness !== undefined ||
      partial.cheekbones !== undefined ||
      partial.jawWidth !== undefined ||
      partial.faceWidth !== undefined
    ) {
      this.applyFaceMorphs();
    }
    if (
      partial.height !== undefined ||
      partial.shoulders !== undefined ||
      partial.chest !== undefined ||
      partial.waist !== undefined ||
      partial.hips !== undefined ||
      partial.muscle !== undefined
    ) {
      this.applyBodyMorphs();
    }
    if (
      partial.headgear !== undefined ||
      partial.hairColor !== undefined ||
      partial.eyewear !== undefined ||
      partial.accentColor !== undefined
    ) {
      this.rebuildHeadAttachments();
    }
    if (
      partial.topColor !== undefined ||
      partial.bottomColor !== undefined ||
      partial.shoeColor !== undefined ||
      partial.hairColor !== undefined
    ) {
      this.applyOutfitColors();
    }
    if (partial.pose !== undefined) {
      this.applyPose();
    }
  }

  randomize() {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const r = (lo, hi) => +(lo + Math.random() * (hi - lo)).toFixed(2);
    const next = {
      preset: 'custom',
      skin: pick(AVATAR_OPTIONS.skins).id,
      noseWidth: r(-0.2, 0.8),
      noseBridge: r(-0.6, 0.3),
      lipFullness: r(-0.1, 0.85),
      cheekbones: r(-0.1, 0.7),
      jawWidth: r(-0.3, 0.55),
      faceWidth: r(-0.25, 0.35),
      height: r(0.94, 1.06),
      shoulders: r(0.92, 1.14),
      chest: r(0.92, 1.14),
      waist: r(0.9, 1.08),
      hips: r(0.94, 1.16),
      muscle: r(0.92, 1.14),
      headgear: pick(AVATAR_OPTIONS.headgears).id,
      hairColor: pick(AVATAR_OPTIONS.hairColors),
      topColor: pick(AVATAR_OPTIONS.outfitColors),
      bottomColor: pick(AVATAR_OPTIONS.outfitColors),
      shoeColor: pick(AVATAR_OPTIONS.outfitColors),
      accentColor: pick(AVATAR_OPTIONS.accentColors),
      eyewear: pick(AVATAR_OPTIONS.eyewear).id,
      pose: pick(AVATAR_OPTIONS.poses).id,
      visible: true
    };
    this.setConfig(next);
    return this.getConfig();
  }

  disposeCurrentRig() {
    if (!this.rig) return;
    const { root, skinCaches, headMount } = this.rig;

    if (headMount) {
      this.clearGroupMeshes(headMount);
      headMount.parent?.remove(headMount);
    }

    (skinCaches || []).forEach((entry) => {
      entry.customTex?.dispose();
    });

    if (root) {
      root.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (!m) return;
            ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach((k) => {
              m[k]?.dispose?.();
            });
            m.dispose();
          });
        }
      });
      this.modelPivot.remove(root);
    }

    this.rig = null;
    this.lastAppliedSkin = 'original';
  }

  clearGroupMeshes(grp) {
    grp.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material?.dispose();
      }
    });
    while (grp.children.length > 0) {
      grp.remove(grp.children[0]);
    }
  }

  loadGender(gender) {
    const cleanGender = gender === 'female' ? 'female' : 'male';
    const url = cleanGender === 'female' ? '/avatar-female.glb' : '/avatar-male.glb';
    const myToken = ++this.loadToken;
    this.activeGender = cleanGender;

    this.loader.load(
      url,
      (gltf) => {
        if (myToken !== this.loadToken) return;
        this.disposeCurrentRig();
        this.setupLoadedModel(gltf.scene, cleanGender);
      },
      undefined,
      (err) => {
        console.error(`Failed to load avatar ${url}:`, err);
      }
    );
  }

  setupLoadedModel(sceneRoot, gender) {
    sceneRoot.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(sceneRoot);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const targetH = gender === 'female' ? 1.69 : 1.77;
    const baseScale = rawSize.y > 0.1 ? targetH / rawSize.y : 1;

    const wrapper = new THREE.Group();
    wrapper.name = `Avatar_${gender}`;
    sceneRoot.scale.setScalar(baseScale);
    sceneRoot.updateMatrixWorld(true);

    const box1 = new THREE.Box3().setFromObject(sceneRoot);
    const ctr1 = box1.getCenter(new THREE.Vector3());
    sceneRoot.position.x -= ctr1.x;
    sceneRoot.position.z -= ctr1.z;
    sceneRoot.position.y -= box1.min.y;
    wrapper.add(sceneRoot);
    this.modelPivot.add(wrapper);
    wrapper.updateMatrixWorld(true);

    const bones = {};
    const restQuats = new Map();
    const restScales = new Map();
    const skinMeshes = [];
    const hairMeshes = [];
    const topMeshes = [];
    const bottomMeshes = [];
    const shoeMeshes = [];
    let headMesh = null;
    let eyesMesh = null;
    let teethMesh = null;

    const maxAniso = this.isMobile ? 2 : 4;
    const cast = !this.isMobile;

    wrapper.traverse((obj) => {
      if (obj.isBone) {
        const clean = obj.name.replace(/^mixamorig:?/i, '').replace(/_\d+$/, '').toLowerCase();
        bones[clean] = obj;
        restQuats.set(obj, obj.quaternion.clone());
        restScales.set(obj, obj.scale.clone());
      }
      if (!obj.isMesh) return;

      obj.castShadow = cast;
      obj.receiveShadow = true;
      obj.frustumCulled = false;

      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (!mat) return;
      const mName = (mat.name || obj.name || '').toLowerCase();

      ['map', 'normalMap', 'roughnessMap', 'metalnessMap'].forEach((k) => {
        if (mat[k] && mat[k].anisotropy > maxAniso) mat[k].anisotropy = maxAniso;
      });

      if (mName.includes('head')) {
        headMesh = obj;
        skinMeshes.push({ mesh: obj, mat, isHead: true });
      } else if (mName.includes('body') || mName.includes('hands')) {
        skinMeshes.push({ mesh: obj, mat, isHead: false });
      } else if (mName.includes('eyes')) {
        eyesMesh = obj;
      } else if (mName.includes('teeth')) {
        teethMesh = obj;
      } else if (mName.includes('hair')) {
        hairMeshes.push({ mesh: obj, mat, origColor: mat.color.clone() });
      } else if (mName.includes('top') || mName.includes('shirt')) {
        topMeshes.push({ mesh: obj, mat, origColor: mat.color.clone() });
      } else if (mName.includes('jeans') || mName.includes('pant')) {
        bottomMeshes.push({ mesh: obj, mat, origColor: mat.color.clone() });
      } else if (mName.includes('shoes') || mName.includes('shoe')) {
        shoeMeshes.push({ mesh: obj, mat, origColor: mat.color.clone() });
      }
    });

    // Auto-orient wrapper so character faces +Z in local modelPivot space
    if (eyesMesh && headMesh) {
      const eBox = new THREE.Box3().setFromObject(eyesMesh);
      const hBox = new THREE.Box3().setFromObject(headMesh);
      const eLocal = this.modelPivot.worldToLocal(eBox.getCenter(new THREE.Vector3()));
      const hLocal = this.modelPivot.worldToLocal(hBox.getCenter(new THREE.Vector3()));
      if (eLocal.z < hLocal.z - 0.01) {
        wrapper.rotation.y = Math.PI;
        wrapper.updateMatrixWorld(true);
      }
    }

    // Record bind-pose foot height so posed/scaled knees keep shoes planted at y = 0
    const restFootMinY = this.measureFootBoneMinY(bones);

    // Measure facial landmarks cleanly without touching GLB buffers yet
    const faceLandmarks = this.measureFaceLandmarks(headMesh, eyesMesh, teethMesh);

    // Mount an attachment anchor on Head bone centered at the true skull center
    let headMount = null;
    const headBone = bones['head'];
    if (headBone && faceLandmarks) {
      headMount = new THREE.Group();
      headMount.name = 'HeadAccessoryMount';
      const anchorWorld = faceLandmarks.skullCenterLocal.clone().applyMatrix4(this.modelPivot.matrixWorld);
      this.modelPivot.parent.add(headMount);
      headMount.position.copy(anchorWorld);
      headMount.quaternion.copy(this.modelPivot.getWorldQuaternion(new THREE.Quaternion()));
      headMount.scale.setScalar(1);
      headMount.updateMatrixWorld(true);
      headBone.attach(headMount);
    }

    this.rig = {
      root: wrapper,
      gender,
      bones,
      restQuats,
      restScales,
      restFootMinY,
      headMesh,
      faceLandmarks,
      faceData: null,
      skinMeshes,
      skinCaches: null,
      hairMeshes,
      topMeshes,
      bottomMeshes,
      shoeMeshes,
      headMount,
      baseScale
    };

    this.applyPose();
    this.applyBodyMorphs();
    if (this.config.skin && this.config.skin !== 'original') {
      this.applySkinTone();
    }
    this.applyFaceMorphs();
    this.applyOutfitColors();
    this.rebuildHeadAttachments();

    if (this.lastPlacement) {
      this.positionForCar(this.lastPlacement.carBox, this.lastPlacement.forwardDir, this.lastPlacement.rightDir);
    }
  }

  measureFootBoneMinY(bones) {
    this.modelPivot.updateMatrixWorld(true);
    const invPivot = this.modelPivot.matrixWorld.clone().invert();
    let minY = Infinity;
    const v = new THREE.Vector3();
    ['leftfoot', 'rightfoot', 'lefttoebase', 'righttoebase'].forEach((k) => {
      const b = bones[k];
      if (!b) return;
      b.getWorldPosition(v).applyMatrix4(invPivot);
      if (v.y < minY) minY = v.y;
    });
    return Number.isFinite(minY) ? minY : 0;
  }

  regroundFeet() {
    if (!this.rig) return;
    const { root, bones, restFootMinY } = this.rig;
    root.position.y = 0;
    const curMinY = this.measureFootBoneMinY(bones);
    const delta = curMinY - restFootMinY;
    if (Math.abs(delta) < 0.35) {
      root.position.y = -delta;
    }
  }

  measureFaceLandmarks(headMesh, eyesMesh, teethMesh) {
    if (!headMesh || !headMesh.geometry) return null;
    this.modelPivot.updateMatrixWorld(true);
    const invPivot = this.modelPivot.matrixWorld.clone().invert();

    const boxInCanon = (mesh) => {
      if (!mesh || !mesh.geometry) return null;
      const b = new THREE.Box3();
      const pos = mesh.geometry.attributes.position;
      const m = invPivot.clone().multiply(mesh.matrixWorld);
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m);
        b.expandByPoint(v);
      }
      return b;
    };

    const headBox = boxInCanon(headMesh);
    const eyesBox = boxInCanon(eyesMesh);
    const teethBox = boxInCanon(teethMesh);
    if (!headBox || headBox.isEmpty()) return null;

    const headCenter = headBox.getCenter(new THREE.Vector3());
    const headSize = headBox.getSize(new THREE.Vector3());

    const cx = eyesBox ? (eyesBox.min.x + eyesBox.max.x) * 0.5 : headCenter.x;
    const eyeY = eyesBox ? (eyesBox.min.y + eyesBox.max.y) * 0.5 : headBox.min.y + headSize.y * 0.56;
    const eyeZ = eyesBox ? eyesBox.max.z : headBox.max.z - headSize.z * 0.14;
    const ipd = eyesBox ? clamp((eyesBox.max.x - eyesBox.min.x) * 0.62, 0.052, 0.074) : 0.062;
    const mouthY = teethBox ? (teethBox.min.y + teethBox.max.y) * 0.5 : eyeY - ipd * 1.05;
    const mouthZ = teethBox ? teethBox.max.z : eyeZ - 0.005;
    const mouthW = teethBox ? clamp(teethBox.max.x - teethBox.min.x, 0.040, 0.068) : ipd * 0.85;

    const skullCenterLocal = new THREE.Vector3(cx, eyeY + 0.015, eyeZ - 0.088);

    return {
      headBox,
      headSize,
      skullCenterLocal,
      cx,
      eyeY,
      eyeZ,
      ipd,
      mouthY,
      mouthZ,
      mouthW
    };
  }

  ensureFaceMorphData() {
    if (!this.rig || !this.rig.headMesh || !this.rig.faceLandmarks) return null;
    if (this.rig.faceData) return this.rig.faceData;

    const headMesh = this.rig.headMesh;
    const lm = this.rig.faceLandmarks;
    const geom = headMesh.geometry;
    const oldPos = geom.attributes.position;
    if (!oldPos) return null;

    this.modelPivot.updateMatrixWorld(true);
    const invPivot = this.modelPivot.matrixWorld.clone().invert();
    const headToCanon = invPivot.clone().multiply(headMesh.matrixWorld);
    const canonToHead = headToCanon.clone().invert();

    const count = oldPos.count;
    const baseLocal = new Float32Array(count * 3);
    const baseCanon = new Float32Array(count * 3);
    const v = new THREE.Vector3();

    // Properly de-quantize positions (Int16 normalized -> Float32)
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(oldPos, i);
      baseLocal[i * 3] = v.x;
      baseLocal[i * 3 + 1] = v.y;
      baseLocal[i * 3 + 2] = v.z;
      v.applyMatrix4(headToCanon);
      baseCanon[i * 3] = v.x;
      baseCanon[i * 3 + 1] = v.y;
      baseCanon[i * 3 + 2] = v.z;
    }

    const livePos = new Float32Array(baseLocal);
    const floatPosAttr = new THREE.BufferAttribute(livePos, 3);
    geom.setAttribute('position', floatPosAttr);

    // CRITICAL: De-quantize Int8/Int16 normals into Float32BufferAttribute so computeVertexNormals() never zeroes them!
    const oldNorm = geom.attributes.normal;
    const baseNormal = new Float32Array(count * 3);
    if (oldNorm) {
      for (let i = 0; i < count; i++) {
        v.fromBufferAttribute(oldNorm, i);
        if (v.lengthSq() > 1e-8) v.normalize();
        else v.set(0, 0, 1);
        baseNormal[i * 3] = v.x;
        baseNormal[i * 3 + 1] = v.y;
        baseNormal[i * 3 + 2] = v.z;
      }
    }
    const liveNorm = new Float32Array(baseNormal);
    const floatNormAttr = new THREE.BufferAttribute(liveNorm, 3);
    geom.setAttribute('normal', floatNormAttr);

    // Remove quantized tangent attribute if present so Three.js uses live screen-space tangent frames
    if (geom.attributes.tangent) {
      geom.deleteAttribute('tangent');
    }

    const deltaMat3 = new THREE.Matrix3().setFromMatrix4(canonToHead);

    this.rig.faceData = {
      geom,
      posAttr: floatPosAttr,
      normAttr: floatNormAttr,
      count,
      baseLocal,
      baseNormal,
      baseCanon,
      deltaMat3,
      ...lm
    };
    return this.rig.faceData;
  }

  applyFaceMorphs() {
    if (!this.rig) return;

    const noseW = clamp(this.config.noseWidth || 0, -1, 1);
    const noseB = clamp(this.config.noseBridge || 0, -1, 1);
    const lips = clamp(this.config.lipFullness || 0, -1, 1);
    const cheeks = clamp(this.config.cheekbones || 0, -1, 1);
    const jaw = clamp(this.config.jawWidth || 0, -1, 1);
    const faceW = clamp(this.config.faceWidth || 0, -1, 1);

    const hasAny =
      Math.abs(noseW) + Math.abs(noseB) + Math.abs(lips) + Math.abs(cheeks) + Math.abs(jaw) + Math.abs(faceW) > 0.001;

    // At 0, restore exact original vertices AND exact original Float32 normals (never touch quantized buffers)
    if (!hasAny) {
      if (this.rig.faceData) {
        this.rig.faceData.posAttr.array.set(this.rig.faceData.baseLocal);
        this.rig.faceData.posAttr.needsUpdate = true;
        this.rig.faceData.normAttr.array.set(this.rig.faceData.baseNormal);
        this.rig.faceData.normAttr.needsUpdate = true;
      }
      return;
    }

    const fd = this.ensureFaceMorphData();
    if (!fd) return;

    const {
      geom, posAttr, normAttr, count, baseLocal, baseNormal, baseCanon, deltaMat3,
      cx, eyeY, eyeZ, ipd, mouthY, mouthZ, mouthW
    } = fd;

    const out = posAttr.array;
    const spanEM = Math.max(0.045, eyeY - mouthY);
    const noseTipY = mouthY + spanEM * 0.42;
    const noseBridgeY = eyeY - spanEM * 0.10;
    const cheekY = eyeY - spanEM * 0.34;
    const cheekX = ipd * 0.90;
    const jawY = mouthY - spanEM * 0.36;
    const chinY = mouthY - spanEM * 0.62;
    const neckCutY = mouthY - spanEM * 0.94;
    const backCutZ = eyeZ - 0.095;

    const dVec = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const x = baseCanon[i3];
      const y = baseCanon[i3 + 1];
      const z = baseCanon[i3 + 2];

      if (y <= neckCutY || z <= backCutZ) {
        out[i3] = baseLocal[i3];
        out[i3 + 1] = baseLocal[i3 + 1];
        out[i3 + 2] = baseLocal[i3 + 2];
        continue;
      }

      const dx = x - cx;
      const adx = Math.abs(dx);
      const sgnX = dx >= 0 ? 1 : -1;
      const neckMask = smoothstep(neckCutY, neckCutY + 0.026, y);

      const eyeDistX = Math.abs(adx - ipd * 0.50);
      const eyeDistY = Math.abs(y - eyeY);
      const eyeProtect = 1 - Math.exp(-((eyeDistX / 0.017) ** 2 + (eyeDistY / 0.013) ** 2));

      let ox = 0;
      let oy = 0;
      let oz = 0;

      if (noseW !== 0) {
        const wNose =
          Math.exp(-((dx / (ipd * 0.44)) ** 2)) *
          Math.exp(-(((y - noseTipY) / 0.018) ** 2)) *
          smoothstep(eyeZ - 0.022, eyeZ + 0.004, z) *
          eyeProtect;
        if (wNose > 0.002) {
          ox += sgnX * Math.min(1, adx / 0.013) * wNose * (noseW * 0.0068);
          oz += Math.exp(-((dx / 0.018) ** 2)) * wNose * (noseW * 0.0022);
        }
      }

      if (noseB !== 0) {
        const wBridge =
          Math.exp(-((dx / 0.016) ** 2)) *
          Math.exp(-(((y - noseBridgeY) / 0.021) ** 2)) *
          smoothstep(eyeZ - 0.016, eyeZ + 0.005, z) *
          eyeProtect;
        if (wBridge > 0.002) {
          oz += wBridge * (noseB * 0.0052);
          ox -= sgnX * Math.min(1, adx / 0.012) * wBridge * (noseB * 0.0022);
        }
      }

      if (lips !== 0) {
        const wLip =
          Math.exp(-((dx / (mouthW * 0.66)) ** 2)) *
          Math.exp(-(((y - mouthY) / 0.017) ** 2)) *
          smoothstep(mouthZ - 0.022, mouthZ + 0.004, z);
        if (wLip > 0.002) {
          oz += wLip * (lips * 0.0065);
          oy += Math.tanh((y - mouthY) / 0.006) * wLip * (lips * 0.0038);
        }
      }

      if (cheeks !== 0) {
        const wCheek =
          Math.exp(-(((adx - cheekX) / 0.025) ** 2)) *
          Math.exp(-(((y - cheekY) / 0.022) ** 2)) *
          smoothstep(eyeZ - 0.068, eyeZ - 0.016, z) *
          eyeProtect;
        if (wCheek > 0.002) {
          ox += sgnX * wCheek * (cheeks * 0.0062);
          oz += wCheek * (cheeks * 0.0045);
        }
      }

      if (jaw !== 0) {
        const wJaw =
          Math.exp(-(((adx - ipd * 0.84) / 0.032) ** 2)) *
          Math.exp(-(((y - jawY) / 0.028) ** 2)) *
          smoothstep(eyeZ - 0.09, eyeZ - 0.028, z) *
          neckMask;
        const wChin =
          Math.exp(-((dx / 0.026) ** 2)) *
          Math.exp(-(((y - chinY) / 0.022) ** 2)) *
          smoothstep(mouthZ - 0.036, mouthZ - 0.002, z) *
          neckMask;
        ox += sgnX * wJaw * (jaw * 0.0072);
        oz += wChin * (jaw * 0.0044);
      }

      if (faceW !== 0) {
        const wFace =
          Math.exp(-(((y - (eyeY - 0.02)) / 0.068) ** 2)) *
          smoothstep(eyeZ - 0.088, eyeZ - 0.028, z) *
          neckMask *
          (0.35 + 0.65 * eyeProtect);
        ox += dx * 0.08 * wFace * faceW;
      }

      if (ox !== 0 || oy !== 0 || oz !== 0) {
        dVec.set(ox, oy, oz).applyMatrix3(deltaMat3);
        out[i3] = baseLocal[i3] + dVec.x;
        out[i3 + 1] = baseLocal[i3 + 1] + dVec.y;
        out[i3 + 2] = baseLocal[i3 + 2] + dVec.z;
      } else {
        out[i3] = baseLocal[i3];
        out[i3 + 1] = baseLocal[i3 + 1];
        out[i3 + 2] = baseLocal[i3 + 2];
      }
    }

    posAttr.needsUpdate = true;

    // Safe Float32 normal recompute with automatic fallback for any degenerate vertex
    geom.computeVertexNormals();
    const nArr = normAttr.array;
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const nx = nArr[i3];
      const ny = nArr[i3 + 1];
      const nz = nArr[i3 + 2];
      const lenSq = nx * nx + ny * ny + nz * nz;
      if (!Number.isFinite(lenSq) || lenSq < 0.01) {
        nArr[i3] = baseNormal[i3];
        nArr[i3 + 1] = baseNormal[i3 + 1];
        nArr[i3 + 2] = baseNormal[i3 + 2];
      }
    }
    normAttr.needsUpdate = true;
  }

  ensureSkinCaches() {
    if (!this.rig) return [];
    if (this.rig.skinCaches) return this.rig.skinCaches;

    const caches = [];
    const maxDim = this.isMobile ? 512 : 1024;
    const seenMats = new Set();

    this.rig.skinMeshes.forEach(({ mat, isHead }) => {
      if (!mat || seenMats.has(mat)) return;
      seenMats.add(mat);

      const origMap = mat.map;
      const origColor = mat.color.clone();
      const origRoughness = mat.roughness;

      const entry = {
        mat,
        isHead,
        origMap,
        origColor,
        origRoughness,
        canvas: null,
        ctx: null,
        srcData: null,
        avgLuma: 155,
        customTex: null
      };

      const img = origMap?.image;
      if (img && (img.width || img.naturalWidth)) {
        const iw = img.width || img.naturalWidth;
        const ih = img.height || img.naturalHeight;
        const scale = Math.min(1, maxDim / Math.max(iw, ih));
        const w = Math.max(64, Math.round(iw * scale));
        const h = Math.max(64, Math.round(ih * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        let lumaSum = 0;
        let lumaCount = 0;
        for (let i = 0; i < data.length; i += 16) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const l = 0.299 * r + 0.587 * g + 0.114 * b;
          if (l > 48 && l < 245 && r >= b * 0.92) {
            lumaSum += l;
            lumaCount++;
          }
        }

        const customTex = new THREE.CanvasTexture(canvas);
        customTex.flipY = origMap.flipY;
        customTex.colorSpace = origMap.colorSpace || THREE.SRGBColorSpace;
        customTex.wrapS = origMap.wrapS;
        customTex.wrapT = origMap.wrapT;
        customTex.anisotropy = this.isMobile ? 2 : 4;

        entry.canvas = canvas;
        entry.ctx = ctx;
        entry.srcData = new Uint8ClampedArray(data);
        entry.avgLuma = lumaCount > 50 ? lumaSum / lumaCount : 155;
        entry.customTex = customTex;
      }

      caches.push(entry);
    });

    this.rig.skinCaches = caches;
    return caches;
  }

  applySkinTone() {
    if (!this.rig) return;
    const skin = this.config.skin || 'original';
    this.lastAppliedSkin = skin;

    if (skin === 'original') {
      if (this.rig.skinCaches) {
        this.rig.skinCaches.forEach((entry) => {
          entry.mat.map = entry.origMap;
          entry.mat.color.copy(entry.origColor);
          entry.mat.roughness = entry.origRoughness;
          entry.mat.needsUpdate = true;
        });
      }
      return;
    }

    const caches = this.ensureSkinCaches();
    const [tr, tg, tb] = hexToRgb(skin);
    const targetLuma = 0.299 * tr + 0.587 * tg + 0.114 * tb;
    const darkFactor = clamp((165 - targetLuma) / 115, 0, 1);
    const shadePow = 1.0 + darkFactor * 0.12;
    const chromaKeep = 0.28 - darkFactor * 0.14;

    caches.forEach((entry) => {
      // Natural skin roughness (subtle studio sheen without glossy plastic look)
      const naturalRough = clamp((entry.origRoughness || 0.65), 0.54, 0.72);
      if (entry.ctx && entry.srcData && entry.customTex) {
        const w = entry.canvas.width;
        const h = entry.canvas.height;
        const outImg = entry.ctx.createImageData(w, h);
        const dst = outImg.data;
        const src = entry.srcData;
        const invAvg = 1 / Math.max(40, entry.avgLuma);

        for (let i = 0; i < src.length; i += 4) {
          const a = src[i + 3];
          if (a < 8) {
            dst[i + 3] = a;
            continue;
          }
          const r = src[i];
          const g = src[i + 1];
          const b = src[i + 2];
          const l = 0.299 * r + 0.587 * g + 0.114 * b;

          if (l < 24) {
            dst[i] = r;
            dst[i + 1] = g;
            dst[i + 2] = b;
            dst[i + 3] = a;
            continue;
          }

          const rel = clamp(l * invAvg, 0.18, 1.38);
          const s = Math.pow(rel, shadePow);
          const cr = r - l;
          const cg = g - l;
          const cb = b - l;

          dst[i] = clamp(Math.round(tr * s + cr * chromaKeep), 0, 255);
          dst[i + 1] = clamp(Math.round(tg * s + cg * chromaKeep * 0.78), 0, 255);
          dst[i + 2] = clamp(Math.round(tb * s + cb * chromaKeep * 0.68), 0, 255);
          dst[i + 3] = a;
        }

        entry.ctx.putImageData(outImg, 0, 0);
        entry.customTex.needsUpdate = true;
        entry.mat.map = entry.customTex;
        entry.mat.color.set('#ffffff');
        entry.mat.roughness = naturalRough;
        entry.mat.needsUpdate = true;
      } else {
        entry.mat.color.set(skin);
        entry.mat.roughness = naturalRough;
        entry.mat.needsUpdate = true;
      }
    });
  }

  applyOutfitColors() {
    if (!this.rig) return;
    const applyList = (list, hex) => {
      list.forEach(({ mat, origColor }) => {
        if (!hex || hex === 'original') {
          mat.color.copy(origColor);
        } else {
          mat.color.set(hex);
        }
        mat.needsUpdate = true;
      });
    };
    applyList(this.rig.topMeshes, this.config.topColor);
    applyList(this.rig.bottomMeshes, this.config.bottomColor);
    applyList(this.rig.shoeMeshes, this.config.shoeColor);
    applyList(this.rig.hairMeshes, this.config.hairColor);
  }

  rotateBoneCanon(bone, axisCanon, angleRad) {
    if (!bone || !bone.parent || Math.abs(angleRad) < 1e-5) return;
    this.modelPivot.updateMatrixWorld(true);

    const pivotQ = this.modelPivot.getWorldQuaternion(new THREE.Quaternion());
    const axisWorld = axisCanon.clone().normalize().applyQuaternion(pivotQ);
    const qDeltaWorld = new THREE.Quaternion().setFromAxisAngle(axisWorld, angleRad);

    const parentWorldQ = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    const boneWorldQ = bone.getWorldQuaternion(new THREE.Quaternion());
    bone.quaternion.copy(parentWorldQ.invert().multiply(qDeltaWorld.multiply(boneWorldQ)));
    bone.updateMatrixWorld(true);
  }

  alignBoneToward(bone, childBone, targetDirCanon, bendWeight = 1.0) {
    if (!bone || !childBone || !bone.parent) return;
    this.modelPivot.updateMatrixWorld(true);

    const invPivot = this.modelPivot.matrixWorld.clone().invert();
    const p0 = bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(invPivot);
    const p1 = childBone.getWorldPosition(new THREE.Vector3()).applyMatrix4(invPivot);
    const curDir = p1.sub(p0);
    if (curDir.lengthSq() < 1e-6) return;
    curDir.normalize();

    const tgt = targetDirCanon.clone().normalize();
    const qDeltaCanon = new THREE.Quaternion().setFromUnitVectors(curDir, tgt);
    if (bendWeight < 1.0) {
      qDeltaCanon.slerp(new THREE.Quaternion(), 1 - bendWeight);
    }

    const pivotQ = this.modelPivot.getWorldQuaternion(new THREE.Quaternion());
    const qDeltaWorld = pivotQ.clone().multiply(qDeltaCanon).multiply(pivotQ.clone().invert());

    const parentWorldQ = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    const boneWorldQ = bone.getWorldQuaternion(new THREE.Quaternion());
    const nextWorldQ = qDeltaWorld.multiply(boneWorldQ);
    bone.quaternion.copy(parentWorldQ.invert().multiply(nextWorldQ));
    bone.updateMatrixWorld(true);
  }

  curlRelaxedFingers(bones, strength = 1.0) {
    const hips = bones['hips'];
    if (!hips) return;
    this.modelPivot.updateMatrixWorld(true);
    const invPivot = this.modelPivot.matrixWorld.clone().invert();
    const hipsPos = hips.getWorldPosition(new THREE.Vector3()).applyMatrix4(invPivot);

    ['left', 'right'].forEach((side) => {
      const hand = bones[`${side}hand`];
      if (!hand) return;
      const handPos = hand.getWorldPosition(new THREE.Vector3()).applyMatrix4(invPivot);
      const toBody = hipsPos.clone().sub(handPos).normalize();
      const palmDir = new THREE.Vector3(0, -1, 0).multiplyScalar(0.62).addScaledVector(toBody, 0.38).normalize();

      const fingers = [
        { name: 'index', w: [0.16, 0.24, 0.20] },
        { name: 'middle', w: [0.20, 0.28, 0.24] },
        { name: 'ring', w: [0.24, 0.32, 0.26] },
        { name: 'pinky', w: [0.28, 0.35, 0.28] }
      ];

      fingers.forEach(({ name, w }) => {
        for (let seg = 1; seg <= 3; seg++) {
          const b = bones[`${side}hand${name}${seg}`];
          const next = bones[`${side}hand${name}${seg + 1}`];
          if (b && next) {
            this.alignBoneToward(b, next, palmDir, clamp(w[seg - 1] * strength, 0, 0.55));
          }
        }
      });

      const t1 = bones[`${side}handthumb1`];
      const t2 = bones[`${side}handthumb2`];
      const t3 = bones[`${side}handthumb3`];
      if (t1 && t2) this.alignBoneToward(t1, t2, palmDir, 0.10 * strength);
      if (t2 && t3) this.alignBoneToward(t2, t3, palmDir, 0.14 * strength);
    });
  }

  applyPose() {
    if (!this.rig) return;
    const { bones, restQuats } = this.rig;

    restQuats.forEach((q, b) => b.quaternion.copy(q));
    this.modelPivot.updateMatrixWorld(true);

    const pose = this.config.pose || 'relaxed';
    const X = new THREE.Vector3(1, 0, 0);
    const Y = new THREE.Vector3(0, 1, 0);
    const Z = new THREE.Vector3(0, 0, 1);

    const hips = bones['hips'];
    const spine = bones['spine'];
    const spine1 = bones['spine1'];
    const spine2 = bones['spine2'];
    const neck = bones['neck'];
    const head = bones['head'];
    const lSh = bones['leftshoulder'];
    const rSh = bones['rightshoulder'];
    const lArm = bones['leftarm'];
    const lFore = bones['leftforearm'];
    const lHand = bones['lefthand'];
    const rArm = bones['rightarm'];
    const rFore = bones['rightforearm'];
    const rHand = bones['righthand'];
    const lUpLeg = bones['leftupleg'];
    const lLeg = bones['leftleg'];
    const lFoot = bones['leftfoot'];
    const rUpLeg = bones['rightupleg'];
    const rLeg = bones['rightleg'];
    const rFoot = bones['rightfoot'];

    // 1. Curl fingers naturally in bind pose first (kills stiff paddle-hand look)
    this.curlRelaxedFingers(bones, pose === 'crossed' ? 1.25 : 1.0);

    if (pose === 'crossed') {
      // Confident showroom stance: weight on left leg, slight lean back, arms folded cleanly
      this.rotateBoneCanon(hips, Y, 0.16);
      this.rotateBoneCanon(hips, Z, -0.035);
      this.rotateBoneCanon(spine, Z, 0.025);
      this.rotateBoneCanon(spine1, X, -0.035);
      this.rotateBoneCanon(spine2, Z, 0.02);
      this.rotateBoneCanon(spine2, Y, -0.06);
      this.rotateBoneCanon(head, Y, -0.11);
      this.rotateBoneCanon(head, Z, 0.02);
      this.rotateBoneCanon(head, X, -0.02);

      // Left leg grounded, right leg relaxed slightly forward-out
      this.alignBoneToward(lUpLeg, lLeg, new THREE.Vector3(0.03, -0.998, -0.02));
      this.alignBoneToward(lLeg, lFoot, new THREE.Vector3(0.02, -0.999, -0.02));
      this.alignBoneToward(rUpLeg, rLeg, new THREE.Vector3(-0.11, -0.976, 0.16));
      this.alignBoneToward(rLeg, rFoot, new THREE.Vector3(-0.07, -0.992, -0.08));
      this.rotateBoneCanon(rFoot, Y, -0.22);
      this.rotateBoneCanon(lFoot, Y, 0.10);

      // Shoulders relaxed forward, arms crossed naturally over chest
      this.rotateBoneCanon(lSh, Z, -0.04);
      this.rotateBoneCanon(rSh, Z, 0.04);
      this.alignBoneToward(lArm, lFore, new THREE.Vector3(0.22, -0.82, 0.52));
      this.alignBoneToward(rArm, rFore, new THREE.Vector3(-0.22, -0.82, 0.52));
      this.alignBoneToward(lFore, lHand, new THREE.Vector3(-0.92, 0.12, 0.32));
      this.alignBoneToward(rFore, rHand, new THREE.Vector3(0.92, 0.22, 0.26));
    } else if (pose === 'casual') {
      // Contrapposto hip stance: weight on right leg, left hand resting on belt/hip
      this.rotateBoneCanon(hips, Y, -0.18);
      this.rotateBoneCanon(hips, Z, 0.055);
      this.rotateBoneCanon(spine, Z, -0.035);
      this.rotateBoneCanon(spine2, Z, -0.03);
      this.rotateBoneCanon(spine2, Y, 0.08);
      this.rotateBoneCanon(head, Y, 0.12);
      this.rotateBoneCanon(head, Z, -0.03);

      this.alignBoneToward(rUpLeg, rLeg, new THREE.Vector3(-0.03, -0.998, -0.02));
      this.alignBoneToward(rLeg, rFoot, new THREE.Vector3(-0.02, -0.999, -0.02));
      this.alignBoneToward(lUpLeg, lLeg, new THREE.Vector3(0.14, -0.968, 0.18));
      this.alignBoneToward(lLeg, lFoot, new THREE.Vector3(0.08, -0.992, -0.09));
      this.rotateBoneCanon(lFoot, Y, 0.24);
      this.rotateBoneCanon(rFoot, Y, -0.12);

      this.rotateBoneCanon(lSh, Z, -0.05);
      this.rotateBoneCanon(rSh, Z, 0.07);
      this.alignBoneToward(lArm, lFore, new THREE.Vector3(0.56, -0.78, -0.10));
      this.alignBoneToward(lFore, lHand, new THREE.Vector3(-0.74, -0.60, 0.28));
      this.alignBoneToward(rArm, rFore, new THREE.Vector3(-0.10, -0.992, -0.03));
      this.alignBoneToward(rFore, rHand, new THREE.Vector3(0.04, -0.96, 0.24));
    } else if (pose === 'ready') {
      // Grounded athletic track stance
      this.rotateBoneCanon(hips, Y, -0.22);
      this.rotateBoneCanon(spine1, X, 0.06);
      this.rotateBoneCanon(spine2, Y, 0.10);
      this.rotateBoneCanon(head, Y, 0.14);
      this.rotateBoneCanon(head, X, -0.03);

      this.alignBoneToward(lUpLeg, lLeg, new THREE.Vector3(0.14, -0.955, 0.22));
      this.alignBoneToward(lLeg, lFoot, new THREE.Vector3(0.10, -0.985, -0.10));
      this.alignBoneToward(rUpLeg, rLeg, new THREE.Vector3(-0.12, -0.965, -0.16));
      this.alignBoneToward(rLeg, rFoot, new THREE.Vector3(-0.08, -0.985, -0.12));
      this.rotateBoneCanon(lFoot, Y, 0.20);
      this.rotateBoneCanon(rFoot, Y, -0.18);

      this.rotateBoneCanon(lSh, Z, -0.04);
      this.rotateBoneCanon(rSh, Z, 0.04);
      this.alignBoneToward(lArm, lFore, new THREE.Vector3(0.20, -0.94, 0.22));
      this.alignBoneToward(lFore, lHand, new THREE.Vector3(-0.14, -0.78, 0.60));
      this.alignBoneToward(rArm, rFore, new THREE.Vector3(-0.20, -0.94, 0.18));
      this.alignBoneToward(rFore, rHand, new THREE.Vector3(0.14, -0.80, 0.58));
    } else {
      // Natural relaxed contrapposto showroom stance (asymmetric weight shift, soft knee, relaxed arms)
      this.rotateBoneCanon(hips, Y, -0.14);
      this.rotateBoneCanon(hips, Z, 0.035);
      this.rotateBoneCanon(spine, Z, -0.022);
      this.rotateBoneCanon(spine1, X, -0.015);
      this.rotateBoneCanon(spine2, Z, -0.018);
      this.rotateBoneCanon(spine2, Y, 0.06);
      this.rotateBoneCanon(neck, Y, 0.04);
      this.rotateBoneCanon(head, Y, 0.07);
      this.rotateBoneCanon(head, Z, -0.02);

      // Weight on right leg, left leg relaxed slightly forward-out with soft knee bend
      this.alignBoneToward(rUpLeg, rLeg, new THREE.Vector3(-0.035, -0.998, -0.02));
      this.alignBoneToward(rLeg, rFoot, new THREE.Vector3(-0.02, -0.999, -0.02));
      this.alignBoneToward(lUpLeg, lLeg, new THREE.Vector3(0.105, -0.980, 0.14));
      this.alignBoneToward(lLeg, lFoot, new THREE.Vector3(0.065, -0.994, -0.07));
      this.rotateBoneCanon(lFoot, Y, 0.20);
      this.rotateBoneCanon(rFoot, Y, -0.10);

      // Relaxed shoulder drop + natural close-hanging arms with soft elbow bend
      this.rotateBoneCanon(lSh, Z, -0.06);
      this.rotateBoneCanon(rSh, Z, 0.06);
      this.alignBoneToward(rArm, rFore, new THREE.Vector3(-0.10, -0.992, -0.03));
      this.alignBoneToward(rFore, rHand, new THREE.Vector3(0.04, -0.962, 0.22));
      this.alignBoneToward(lArm, lFore, new THREE.Vector3(0.12, -0.986, 0.05));
      this.alignBoneToward(lFore, lHand, new THREE.Vector3(-0.09, -0.928, 0.32));
    }

    this.rig.posedHeadQuat = head ? head.quaternion.clone() : null;
    this.rig.posedSpineQuat = spine2 ? spine2.quaternion.clone() : null;
    this.regroundFeet();
  }

  applyBodyMorphs() {
    if (!this.rig) return;
    const { root, bones, restScales } = this.rig;

    restScales.forEach((s, b) => b.scale.copy(s));

    const height = clamp(this.config.height || 1, 0.86, 1.12);
    const shoulders = clamp(this.config.shoulders || 1, 0.82, 1.22);
    const chest = clamp(this.config.chest || 1, 0.82, 1.24);
    const waist = clamp(this.config.waist || 1, 0.82, 1.22);
    const hips = clamp(this.config.hips || 1, 0.84, 1.28);
    const muscle = clamp(this.config.muscle || 1, 0.82, 1.24);

    root.scale.set(1, height, 1);

    const isDefaultBody =
      Math.abs(height - 1) + Math.abs(shoulders - 1) + Math.abs(chest - 1) +
      Math.abs(waist - 1) + Math.abs(hips - 1) + Math.abs(muscle - 1) < 0.001;

    if (!isDefaultBody) {
      const mulScale = (key, sx, sy, sz) => {
        const b = bones[key];
        if (!b) return;
        const r = restScales.get(b) || new THREE.Vector3(1, 1, 1);
        b.scale.set(r.x * sx, r.y * sy, r.z * sz);
      };

      mulScale('hips', hips, 1, 1 + (hips - 1) * 0.85);
      mulScale('spine', waist / hips, 1, (1 + (waist - 1) * 0.85) / (1 + (hips - 1) * 0.85));
      mulScale('spine2', shoulders / waist, 1, chest / (1 + (waist - 1) * 0.85));
      mulScale('neck', 1 / shoulders, 1 / Math.sqrt(height), 1 / chest);

      const armBulkX = muscle / shoulders;
      const armBulkZ = muscle / chest;
      ['leftarm', 'rightarm'].forEach((k) => mulScale(k, armBulkX, 1, armBulkZ));
      ['lefthand', 'righthand'].forEach((k) => mulScale(k, 1 / muscle, 1, 1 / muscle));

      const legBulkX = (muscle * (0.5 + 0.5 * hips)) / hips;
      const legBulkZ = (muscle * (0.5 + 0.5 * hips)) / (1 + (hips - 1) * 0.85);
      ['leftupleg', 'rightupleg'].forEach((k) => mulScale(k, legBulkX, 1, legBulkZ));
      ['leftfoot', 'rightfoot'].forEach((k) => {
        const f = muscle * (0.5 + 0.5 * hips);
        mulScale(k, 1 / f, 1, 1 / f);
      });
    }

    this.regroundFeet();
  }

  rebuildHeadAttachments() {
    if (!this.rig) return;
    const { hairMeshes, headMount, faceLandmarks } = this.rig;
    const hg = this.config.headgear || 'original';

    hairMeshes.forEach(({ mesh }) => {
      mesh.visible = hg === 'original';
    });

    if (!headMount || !faceLandmarks) return;
    this.clearGroupMeshes(headMount);

    const eye = this.config.eyewear || 'none';
    if (hg === 'original' && eye === 'none') return;

    const seg = this.isMobile ? 8 : 12;
    const cast = !this.isMobile;
    const hairHex = this.config.hairColor && this.config.hairColor !== 'original' ? this.config.hairColor : '#121114';
    const accentColor = this.config.accentColor || '#e11d48';

    const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.92, metalness: 0.02 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.35, metalness: 0.35 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#0c0d11', roughness: 0.18, metalness: 0.72 });
    const boneMat = new THREE.MeshStandardMaterial({ color: '#ece9e1', roughness: 0.38, metalness: 0.06 });

    const mk = (geo, mat) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      return m;
    };

    const sc = faceLandmarks.skullCenterLocal;
    const topY = Math.max(0.085, faceLandmarks.headBox.max.y - sc.y);
    const rx = 0.082;
    const rz = 0.098;
    const eyeRelY = faceLandmarks.eyeY - sc.y;
    const eyeRelZ = faceLandmarks.eyeZ - sc.z;

    if (hg === 'fade') {
      const crown = mk(new THREE.SphereGeometry(rx * 1.08, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
      crown.scale.set(1.0, 0.92, rz / rx);
      crown.position.set(0, topY - rx * 0.78, -0.005);
      headMount.add(crown);
    } else if (hg === 'hightop') {
      const base = mk(new THREE.SphereGeometry(rx * 1.06, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
      base.scale.set(1.0, 0.85, rz / rx);
      base.position.set(0, topY - rx * 0.74, -0.005);
      headMount.add(base);

      const top = mk(new THREE.CylinderGeometry(rx * 0.96, rx * 0.90, 0.072, 14), hairMat);
      top.scale.set(1.0, 1.0, 1.12);
      top.position.set(0, topY + 0.025, -0.005);
      headMount.add(top);
    } else if (hg === 'afro') {
      const puff = mk(new THREE.IcosahedronGeometry(rx * 1.58, 2), hairMat);
      puff.scale.set(1.05, 0.98, 1.06);
      puff.position.set(0, topY - 0.015, -0.02);
      headMount.add(puff);
    } else if (hg === 'locs') {
      const crown = mk(new THREE.SphereGeometry(rx * 1.08, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
      crown.scale.set(1.0, 0.88, rz / rx);
      crown.position.set(0, topY - rx * 0.74, -0.008);
      headMount.add(crown);

      const lockCount = this.isMobile ? 12 : 16;
      for (let i = 0; i < lockCount; i++) {
        const a = (i / lockCount) * Math.PI * 1.65 - Math.PI * 0.825;
        const loc = mk(new THREE.CapsuleGeometry(0.014, 0.145, 4, 6), hairMat);
        loc.position.set(Math.sin(a) * (rx * 1.10), topY - 0.065, -Math.cos(a) * (rz * 0.98) - 0.008);
        loc.rotation.set(0.22 * Math.cos(a), 0, -Math.sin(a) * 0.20);
        headMount.add(loc);
      }
    } else if (hg === 'braids') {
      const rows = 7;
      for (let i = 0; i < rows; i++) {
        const frac = (i / (rows - 1)) * 2 - 1;
        const rowX = frac * rx * 0.78;
        const arc = mk(new THREE.TorusGeometry(rz * 0.98, 0.011, 6, 12, Math.PI * 0.92), hairMat);
        arc.rotation.y = Math.PI / 2;
        arc.rotation.x = -0.1;
        arc.position.set(rowX, topY - rz * 0.80, -0.006);
        headMount.add(arc);

        const tail = mk(new THREE.CapsuleGeometry(0.011, 0.15, 4, 6), hairMat);
        tail.position.set(rowX * 0.88, topY - 0.14, -(rz * 1.0) - 0.01);
        tail.rotation.x = 0.14;
        headMount.add(tail);
      }
    } else if (hg === 'cap') {
      const dome = mk(new THREE.SphereGeometry(rx * 1.16, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), accentMat);
      dome.scale.set(1.0, 0.92, rz / rx);
      dome.position.set(0, topY - rx * 0.72, -0.004);
      headMount.add(dome);

      const brim = mk(new THREE.CylinderGeometry(rx * 1.14, rx * 1.18, 0.011, 14, 1, false, -Math.PI * 0.42, Math.PI * 0.84), accentMat);
      brim.position.set(0, topY - rx * 0.68, rz * 0.64);
      brim.rotation.x = 0.12;
      headMount.add(brim);
    } else if (hg === 'helmet') {
      const shellMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.15, metalness: 0.58 });
      const shell = mk(new THREE.SphereGeometry(rx * 1.62, 16, 14), shellMat);
      shell.scale.set(0.96, 1.04, 1.14);
      shell.position.set(0, 0.01, -0.006);
      headMount.add(shell);

      const visor = mk(new THREE.CylinderGeometry(rx * 1.58, rx * 1.54, 0.085, 14, 1, true, -Math.PI * 0.36, Math.PI * 0.72), darkMat);
      visor.position.set(0, eyeRelY, 0.018);
      headMount.add(visor);
    } else if (hg === 'skull') {
      const mask = mk(new THREE.SphereGeometry(rx * 1.24, 14, 12, -Math.PI * 0.45, Math.PI * 0.9, 0.25, Math.PI * 0.72), boneMat);
      mask.rotation.y = Math.PI * 0.5;
      mask.position.set(0, -0.008, 0.015);
      headMount.add(mask);

      [-0.036, 0.036].forEach((ex) => {
        const socket = mk(new THREE.SphereGeometry(0.022, 8, 8), darkMat);
        socket.position.set(ex, eyeRelY, eyeRelZ + 0.024);
        socket.scale.set(1.0, 0.82, 0.5);
        headMount.add(socket);
      });
    }

    if (hg !== 'helmet' && hg !== 'skull' && eye !== 'none') {
      if (eye === 'shades') {
        const frame = mk(new THREE.BoxGeometry(faceLandmarks.ipd * 2.15, 0.034, 0.016), darkMat);
        frame.position.set(0, eyeRelY + 0.002, eyeRelZ + 0.022);
        headMount.add(frame);

        const armL = mk(new THREE.BoxGeometry(0.008, 0.010, rz * 1.05), darkMat);
        armL.position.set(faceLandmarks.ipd * 1.05, eyeRelY + 0.004, eyeRelZ - rz * 0.45);
        headMount.add(armL);
        const armR = armL.clone();
        armR.position.x = -armL.position.x;
        headMount.add(armR);
      } else if (eye === 'visor') {
        const visorMat = new THREE.MeshStandardMaterial({
          color: accentColor,
          roughness: 0.1,
          metalness: 0.9,
          emissive: accentColor,
          emissiveIntensity: 0.30
        });
        const visor = mk(new THREE.CylinderGeometry(rx * 1.12, rx * 1.12, 0.038, seg, 1, true, -Math.PI * 0.36, Math.PI * 0.72), visorMat);
        visor.position.set(0, eyeRelY + 0.002, eyeRelZ - rx * 0.88);
        headMount.add(visor);
      }
    }
  }

  positionForCar(carBox, forwardDir, rightDir) {
    if (!carBox || carBox.isEmpty()) return;
    this.lastPlacement = {
      carBox: carBox.clone(),
      forwardDir: forwardDir.clone(),
      rightDir: rightDir.clone()
    };

    const size = carBox.getSize(new THREE.Vector3());
    const center = carBox.getCenter(new THREE.Vector3());
    this.carCenter.copy(center);

    const halfLen = Math.max(size.x, size.z) * 0.5;
    const halfWidth = Math.min(size.x, size.z) * 0.5;

    const pos = center
      .clone()
      .addScaledVector(forwardDir, halfLen * 0.44)
      .addScaledVector(rightDir, -(halfWidth + 0.92));
    pos.y = 0;

    this.group.position.copy(pos);

    // Subtle 3/4 stance angled with the car toward the hero camera
    const lookTarget = pos
      .clone()
      .addScaledVector(forwardDir, 1.35)
      .addScaledVector(rightDir, -1.05);
    lookTarget.y = 0;
    this.group.lookAt(lookTarget);
  }

  update(dt, camera) {
    if (!this.config.visible) {
      this.group.visible = false;
      return;
    }

    if (camera) {
      const dist = camera.position.distanceTo(this.carCenter);
      this.group.visible = dist > 2.05;
    } else {
      this.group.visible = true;
    }

    if (!this.group.visible || !this.rig) return;

    this.animTime += Math.min(0.05, dt || 0.016);
    const { bones, posedHeadQuat, posedSpineQuat } = this.rig;

    if (bones['spine2'] && posedSpineQuat) {
      const breathQ = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(1, 0, 0),
        Math.sin(this.animTime * 1.45) * 0.010
      );
      bones['spine2'].quaternion.copy(posedSpineQuat).multiply(breathQ);
    }

    if (bones['head'] && posedHeadQuat) {
      const lookQ = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        Math.sin(this.animTime * 0.52) * 0.032
      );
      bones['head'].quaternion.copy(posedHeadQuat).multiply(lookQ);
    }
  }
}
