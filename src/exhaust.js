import * as THREE from 'three';

function createSmokeTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  const puffs = [
    [64, 64, 52, 0.34],
    [52, 56, 38, 0.28],
    [76, 58, 36, 0.26],
    [60, 76, 40, 0.24],
    [72, 72, 34, 0.22],
    [64, 48, 32, 0.20]
  ];

  puffs.forEach(([x, y, r, a]) => {
    const g = ctx.createRadialGradient(x, y, r * 0.08, x, y, r);
    g.addColorStop(0, `rgba(218, 224, 234, ${a})`);
    g.addColorStop(0.5, `rgba(176, 185, 200, ${a * 0.55})`);
    g.addColorStop(1, 'rgba(130, 140, 155, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function findRearTipOfMeshes(meshes, backwardDir, filterFn = null) {
  const v = new THREE.Vector3();
  let maxBack = -Infinity;

  meshes.forEach((mesh) => {
    const posAttr = mesh.geometry?.attributes?.position;
    if (!posAttr) return;
    mesh.updateWorldMatrix(true, false);
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
      if (filterFn && !filterFn(v)) continue;
      const d = v.dot(backwardDir);
      if (d > maxBack) maxBack = d;
    }
  });

  if (!Number.isFinite(maxBack)) return null;

  const avg = new THREE.Vector3();
  let count = 0;
  meshes.forEach((mesh) => {
    const posAttr = mesh.geometry?.attributes?.position;
    if (!posAttr) return;
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
      if (filterFn && !filterFn(v)) continue;
      if (v.dot(backwardDir) >= maxBack - 0.07) {
        avg.add(v);
        count++;
      }
    }
  });

  return count > 0 ? avg.divideScalar(count) : null;
}

export class ExhaustSmoke {
  constructor(scene, poolSize = 96) {
    this.scene = scene;
    this.emitters = [];
    this.backwardDir = new THREE.Vector3(0, 0, 1);
    this.rightDir = new THREE.Vector3(1, 0, 0);
    this.emitCarry = 0;
    this.nextEmitter = 0;
    this.cursor = 0;
    this.time = 0;
    this.tmpPos = new THREE.Vector3();

    const smokeTex = createSmokeTexture();
    this.particles = [];

    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.SpriteMaterial({
        map: smokeTex,
        color: new THREE.Color('#c8d0dc'),
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      scene.add(sprite);

      this.particles.push({
        sprite,
        mat,
        active: false,
        age: 0,
        maxAge: 1,
        vel: new THREE.Vector3(),
        startScale: 0.1,
        endScale: 0.8,
        peakOpacity: 0.25,
        rot: 0,
        rotSpeed: 0,
        seed: Math.random() * Math.PI * 2
      });
    }
  }

  attachToCar(carGroup, model, forwardDir, rightDir, tailL, tailR, precomputedBox = null, exhaustLayout = null) {
    this.emitters.forEach((e) => carGroup.remove(e));
    this.emitters = [];
    this.nextEmitter = 0;

    this.backwardDir.copy(forwardDir).negate().normalize();
    this.rightDir.copy(rightDir).normalize();

    const carBox = precomputedBox || new THREE.Box3().setFromObject(model);
    const carSize = carBox.getSize(new THREE.Vector3());
    const carRearDist = Math.max(carSize.x, carSize.z) * 0.5;

    if (exhaustLayout === 'quad-center') {
      const centerLat = carBox.getCenter(new THREE.Vector3()).dot(this.rightDir);
      const rearDist = carRearDist - 0.14;
      const midY = carBox.min.y + carSize.y * 0.57;
      const dx = 0.068;
      const dy = 0.056;
      const quadOffsets = [
        [-dx, dy],
        [dx, dy],
        [-dx, -dy],
        [dx, -dy]
      ];
      quadOffsets.forEach(([ox, oy]) => {
        const marker = new THREE.Object3D();
        marker.position
          .copy(this.backwardDir)
          .multiplyScalar(rearDist + 0.04)
          .addScaledVector(this.rightDir, centerLat + ox);
        marker.position.y = midY + oy;
        carGroup.add(marker);
        this.emitters.push(marker);
      });
      return;
    }

    let leftTip = null;
    let rightTip = null;
    const panBumperChrome = [];
    const exhaustLeftMeshes = [];
    const exhaustRightMeshes = [];

    model.traverse((obj) => {
      if (!obj.isMesh) return;
      const full = `${obj.parent?.name || ''} ${obj.name || ''}`.toLowerCase();
      if (full.includes('pan_bumper_r') && full.includes('wheel_42a')) {
        panBumperChrome.push(obj);
      }
      if (/(pan_exhaust_l|w206_exhaust_l)/i.test(full)) {
        exhaustLeftMeshes.push(obj);
      } else if (/(pan_exhaust_r|w206_exhaust_r)/i.test(full)) {
        exhaustRightMeshes.push(obj);
      }
    });

    if (panBumperChrome.length > 0) {
      const lTip = findRearTipOfMeshes(
        panBumperChrome,
        this.backwardDir,
        (v) => v.y < 0.52 && v.dot(this.rightDir) < -0.22
      );
      const rTip = findRearTipOfMeshes(
        panBumperChrome,
        this.backwardDir,
        (v) => v.y < 0.52 && v.dot(this.rightDir) > 0.22
      );
      if (lTip && rTip && lTip.dot(this.backwardDir) > carRearDist - 0.55) {
        leftTip = lTip;
        rightTip = rTip;
      }
    }

    if (!leftTip || !rightTip) {
      const lTip = exhaustLeftMeshes.length
        ? findRearTipOfMeshes(exhaustLeftMeshes, this.backwardDir, (v) => v.y < 0.55)
        : null;
      const rTip = exhaustRightMeshes.length
        ? findRearTipOfMeshes(exhaustRightMeshes, this.backwardDir, (v) => v.y < 0.55)
        : null;

      const lValid = lTip && lTip.dot(this.backwardDir) > carRearDist - 0.65;
      const rValid = rTip && rTip.dot(this.backwardDir) > carRearDist - 0.65;

      if (lValid && rValid) {
        leftTip = lTip;
        rightTip = rTip;
      } else if (lValid) {
        leftTip = lTip;
        const lat = lTip.dot(this.rightDir);
        rightTip = lTip.clone().addScaledVector(this.rightDir, -2 * lat);
      } else if (rValid) {
        rightTip = rTip;
        const lat = rTip.dot(this.rightDir);
        leftTip = rTip.clone().addScaledVector(this.rightDir, -2 * lat);
      }
    }

    if (!leftTip || !rightTip) {
      let lateral = 0.58;
      if (!tailL.isEmpty() && !tailR.isEmpty()) {
        const lLat = Math.abs(tailL.getCenter(new THREE.Vector3()).dot(rightDir));
        const rLat = Math.abs(tailR.getCenter(new THREE.Vector3()).dot(rightDir));
        const avgLat = (lLat + rLat) * 0.5;
        if (avgLat > 0.35 && avgLat < 1.1) lateral = avgLat * 0.78;
      }
      leftTip = new THREE.Vector3()
        .addScaledVector(this.backwardDir, carRearDist - 0.08)
        .addScaledVector(this.rightDir, -lateral);
      leftTip.y = 0.27;

      rightTip = new THREE.Vector3()
        .addScaledVector(this.backwardDir, carRearDist - 0.08)
        .addScaledVector(this.rightDir, lateral);
      rightTip.y = 0.27;
    }

    [leftTip, rightTip].forEach((pos) => {
      const marker = new THREE.Object3D();
      marker.position.copy(pos).addScaledVector(this.backwardDir, 0.05);
      carGroup.add(marker);
      this.emitters.push(marker);
    });
  }

  spawnPuff(emitter, intensity, launching) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.particles.length;

    emitter.getWorldPosition(this.tmpPos);
    const jitterSide = (Math.random() - 0.5) * 0.055;
    const jitterUp = (Math.random() - 0.5) * 0.035;

    p.sprite.position
      .copy(this.tmpPos)
      .addScaledVector(this.rightDir, jitterSide)
      .add(new THREE.Vector3(0, jitterUp, 0));

    const speed = launching
      ? 2.8 + Math.random() * 1.35
      : 0.65 + intensity * 2.1 + Math.random() * 0.4;

    const spreadSide = (Math.random() - 0.5) * (0.24 + intensity * 0.42);
    const spreadUp = 0.06 + Math.random() * 0.2;

    p.vel
      .copy(this.backwardDir).multiplyScalar(speed)
      .addScaledVector(this.rightDir, spreadSide)
      .add(new THREE.Vector3(0, spreadUp, 0));

    p.age = 0;
    p.maxAge = launching
      ? 1.15 + Math.random() * 0.5
      : 1.05 + (1 - intensity) * 0.65 + Math.random() * 0.45;

    p.startScale = 0.085 + intensity * 0.05;
    p.endScale = launching
      ? 1.02 + Math.random() * 0.42
      : 0.52 + intensity * 0.48 + Math.random() * 0.26;

    p.peakOpacity = launching
      ? 0.42 + Math.random() * 0.09
      : 0.17 + intensity * 0.22 + Math.random() * 0.05;

    const shade = launching ? 0.66 : 0.82 - intensity * 0.12;
    p.mat.color.setRGB(shade * 0.96, shade * 0.98, shade * 1.04);

    p.rot = Math.random() * Math.PI * 2;
    p.rotSpeed = (Math.random() - 0.5) * (1.2 + intensity * 1.8);
    p.mat.rotation = p.rot;
    p.mat.opacity = 0;
    p.sprite.scale.setScalar(p.startScale);
    p.sprite.visible = true;
    p.active = true;
  }

  update(dt, { engineOn, rpmNorm, throttle, launching }) {
    this.time += dt;

    if (engineOn && this.emitters.length > 0) {
      const intensity = Math.min(1, Math.max(rpmNorm, throttle || 0));
      const rate = launching ? 60 : 14 + intensity * 32;
      this.emitCarry += dt * rate;

      let count = Math.min(6, Math.floor(this.emitCarry));
      this.emitCarry -= count;

      while (count > 0) {
        const emitter = this.emitters[this.nextEmitter];
        this.nextEmitter = (this.nextEmitter + 1) % this.emitters.length;
        this.spawnPuff(emitter, intensity, launching);
        count--;
      }
    } else {
      this.emitCarry = 0;
    }

    const drag = Math.exp(-dt * 2.2);

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }

      const life = p.age / p.maxAge;

      p.vel.x *= drag;
      p.vel.z *= drag;
      p.vel.y = THREE.MathUtils.lerp(p.vel.y, 0.34, dt * 1.6);

      const swirl = Math.sin(this.time * 2.4 + p.seed + life * 4.0) * 0.16 * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      p.sprite.position.addScaledVector(this.rightDir, swirl);
      if (p.sprite.position.y < 0.08) p.sprite.position.y = 0.08;

      const easedScale = THREE.MathUtils.lerp(p.startScale, p.endScale, Math.pow(life, 0.65));
      p.sprite.scale.setScalar(easedScale);

      p.rot += p.rotSpeed * dt;
      p.mat.rotation = p.rot;

      let alpha;
      if (life < 0.14) {
        alpha = (life / 0.14) * p.peakOpacity;
      } else {
        const fadeOut = 1 - (life - 0.14) / 0.86;
        alpha = Math.pow(fadeOut, 1.7) * p.peakOpacity;
      }
      p.mat.opacity = alpha;
    }
  }
}
