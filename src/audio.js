function buildFadeCurve(fadeIn, steps = 32) {
  const curve = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    curve[i] = fadeIn ? Math.sin(t * Math.PI * 0.5) : Math.cos(t * Math.PI * 0.5);
  }
  return curve;
}

const FADE_IN_CURVE = buildFadeCurve(true);
const FADE_OUT_CURVE = buildFadeCurve(false);

const AUDIO_PROFILES = {
  panamera: {
    synth: 'v8-na',
    idleRate: 1.0,
    revSpan: 1.0,
    idleFreq: 760,
    revFreqSpan: 4850,
    gainScale: 1.55
  },
  w206: {
    start: '/w206-start.mp3',
    loop: '/w206-loop.mp3',
    idleRate: 0.96,
    revSpan: 1.28,
    idleFreq: 2500,
    revFreqSpan: 6200,
    gainScale: 2.0
  },
  pagani: {
    synth: 'v12-biturbo',
    idleRate: 1.0,
    revSpan: 1.0,
    idleFreq: 980,
    revFreqSpan: 5800,
    gainScale: 1.48
  }
};

function makeDistortionCurve(amount = 20) {
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * (1 + amount * 0.14) + 0.09 * x * x);
  }
  return curve;
}

function createV12Wave(ctx) {
  const real = new Float32Array(13);
  const imag = new Float32Array([
    0,
    1.0, 0.72, 0.52, 0.34, 0.22, 0.17, 0.11, 0.08, 0.05, 0.038, 0.025, 0.018
  ]);
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

function createV8Wave(ctx) {
  // Heavier lower harmonics with punchy odd/even exhaust growl for 4.8L cross-plane V8
  const real = new Float32Array(11);
  const imag = new Float32Array([
    0,
    1.0, 0.84, 0.62, 0.40, 0.28, 0.18, 0.12, 0.075, 0.045, 0.028
  ]);
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

function createNoiseBuffer(ctx, durationSec = 2.0) {
  const len = Math.floor(ctx.sampleRate * durationSec);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.22) * 0.72));
  }
  return buf;
}

function findActiveBounds(buffer, threshold = 0.008, edgeInset = true) {
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
  const sr = buffer.sampleRate;
  let startIdx = 0;
  let endIdx = ch0.length - 1;

  while (startIdx < endIdx && Math.max(Math.abs(ch0[startIdx]), Math.abs(ch1[startIdx])) < threshold) {
    startIdx++;
  }
  while (endIdx > startIdx && Math.max(Math.abs(ch0[endIdx]), Math.abs(ch1[endIdx])) < threshold) {
    endIdx--;
  }

  let start = startIdx / sr;
  let end = endIdx / sr;
  const rawDur = end - start;

  if (edgeInset && rawDur > 0.75) {
    const inset = Math.min(0.09, rawDur * 0.06);
    start += inset;
    end -= inset;
  }

  if (end - start < 0.25) {
    return { start: 0, end: buffer.duration };
  }
  return { start, end };
}

export class EngineAudio {
  constructor(initialCarId = 'panamera') {
    this.ctx = null;
    this.activeCarId = AUDIO_PROFILES[initialCarId] ? initialCarId : 'panamera';
    this.profile = AUDIO_PROFILES[this.activeCarId];
    this.banks = new Map();
    this.bankPromises = new Map();
    this.bankToken = 0;

    this.startBuf = null;
    this.loopBuf = null;
    this.startBounds = { start: 0, end: 0 };
    this.loopBounds = { start: 0, end: 0 };
    this.masterGain = null;
    this.filter = null;

    this.enabled = false;
    this.loading = false;
    this.engineRunning = false;
    this.igniting = false;
    this.sessionId = 0;

    this.voices = [];
    this.primaryVoice = null;
    this.startVoice = null;
    this.handoffTimer = null;
    this.watchdogId = null;

    // Shared real-time synth engine state (V8 NA + V12 BiTurbo)
    this.v8Wave = null;
    this.v12Wave = null;
    this.noiseBuf = null;
    this.distCurve = makeDistortionCurve(20);
    this.v8DistCurve = makeDistortionCurve(24);
    this.synthRig = null;
    this.synthIgnitionStart = 0;
    this.synthIgnitionUntil = 0;
    this.synthBoost = 0;
    this.lastSynthNorm = 0;
    this.lastSynthTime = 0;
    this.lastOverrunTime = 0;

    this.currentRate = this.profile.idleRate;
    this.lastTickCtxTime = 0;
  }

  isSynthProfile(profile = this.profile) {
    return Boolean(profile && profile.synth);
  }

  ensureSynthAssets() {
    if (!this.ctx) return;
    if (!this.v8Wave) this.v8Wave = createV8Wave(this.ctx);
    if (!this.v12Wave) this.v12Wave = createV12Wave(this.ctx);
    if (!this.noiseBuf) this.noiseBuf = createNoiseBuffer(this.ctx, 2.0);
  }

  async loadBank(carId) {
    const id = AUDIO_PROFILES[carId] ? carId : 'panamera';
    const cfg = AUDIO_PROFILES[id];
    if (this.isSynthProfile(cfg)) return null;
    if (this.banks.has(id)) return this.banks.get(id);
    if (this.bankPromises.has(id)) return this.bankPromises.get(id);

    const p = (async () => {
      const [sRes, lRes] = await Promise.all([fetch(cfg.start), fetch(cfg.loop)]);
      if (!sRes.ok || !lRes.ok) {
        throw new Error(`Audio fetch failed for ${id} (${cfg.start}, ${cfg.loop})`);
      }
      const [sArr, lArr] = await Promise.all([sRes.arrayBuffer(), lRes.arrayBuffer()]);
      const [sBuf, lBuf] = await Promise.all([
        this.ctx.decodeAudioData(sArr),
        this.ctx.decodeAudioData(lArr)
      ]);
      const bank = {
        startBuf: sBuf,
        loopBuf: lBuf,
        startBounds: findActiveBounds(sBuf, 0.008, false),
        loopBounds: findActiveBounds(lBuf, 0.008, true)
      };
      this.banks.set(id, bank);
      return bank;
    })();

    this.bankPromises.set(id, p);
    try {
      return await p;
    } finally {
      this.bankPromises.delete(id);
    }
  }

  applyBank(bank) {
    if (!bank) return;
    this.startBuf = bank.startBuf;
    this.loopBuf = bank.loopBuf;
    this.startBounds = bank.startBounds;
    this.loopBounds = bank.loopBounds;
  }

  async setCar(carId) {
    const nextId = AUDIO_PROFILES[carId] ? carId : 'panamera';
    if (nextId === this.activeCarId && (this.isSynthProfile() || this.loopBuf)) return;

    this.activeCarId = nextId;
    this.profile = AUDIO_PROFILES[nextId];
    this.currentRate = this.profile.idleRate;
    const myToken = ++this.bankToken;

    this.stopVoices(0.14);
    this.startBuf = null;
    this.loopBuf = null;

    if (!this.ctx) return;

    if (this.isSynthProfile()) {
      this.loading = false;
      if (this.enabled && this.engineRunning) {
        this.startSynthRig(false);
      }
      return;
    }

    this.loading = true;
    try {
      const bank = await this.loadBank(nextId);
      if (myToken !== this.bankToken) return;
      this.applyBank(bank);
      if (this.enabled && this.engineRunning && !this.primaryVoice && !this.startVoice) {
        this.startSeamlessLoop(0.35);
      }
    } catch (err) {
      console.error('EngineAudio setCar error:', err);
    } finally {
      if (myToken === this.bankToken) this.loading = false;
    }
  }

  async enable() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 3200;
      this.filter.Q.value = 0.7;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.36 * this.profile.gainScale;

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -3;
      this.limiter.knee.value = 6;
      this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.1;

      this.filter.connect(this.masterGain).connect(this.limiter).connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    if (!this.isSynthProfile() && !this.loopBuf) {
      const myToken = this.bankToken;
      this.loading = true;
      try {
        const bank = await this.loadBank(this.activeCarId);
        if (myToken === this.bankToken) {
          this.applyBank(bank);
        }
      } catch (err) {
        console.error('EngineAudio load error:', err);
      } finally {
        if (myToken === this.bankToken) this.loading = false;
      }
    }

    this.enabled = true;
    this.ensureWatchdog();

    if (this.engineRunning) {
      if (this.isSynthProfile() && !this.synthRig) {
        this.startSynthRig(false);
      } else if (!this.isSynthProfile() && !this.primaryVoice && !this.startVoice && this.loopBuf) {
        this.startSeamlessLoop(0.35);
      }
    }
  }

  disable() {
    this.enabled = false;
    this.stopVoices(0.25);
  }

  ensureWatchdog() {
    if (this.watchdogId) return;
    this.watchdogId = window.setInterval(() => {
      if (this.enabled && this.engineRunning && this.primaryVoice && !this.isSynthProfile()) {
        this.checkCrossfade();
      }
    }, 45);
  }

  // ---------- Real-Time Multi-Engine Synthesizer (V8 NA + V12 BiTurbo) ----------
  playStarterCrank(now, type) {
    if (!this.ctx || !this.noiseBuf) return;
    const isV8 = type === 'v8-na';

    // 1. Quiet electric starter pinion gear whine (deeper on 4.8L V8)
    const motorOsc = this.ctx.createOscillator();
    motorOsc.type = 'triangle';
    motorOsc.frequency.setValueAtTime(isV8 ? 820 : 1060, now);
    motorOsc.frequency.linearRampToValueAtTime(isV8 ? 980 : 1290, now + (isV8 ? 0.52 : 0.44));
    const motorBp = this.ctx.createBiquadFilter();
    motorBp.type = 'bandpass';
    motorBp.frequency.value = isV8 ? 910 : 1180;
    motorBp.Q.value = 5.0;
    const motorGain = this.ctx.createGain();
    motorGain.gain.setValueAtTime(0.0001, now);
    motorGain.gain.linearRampToValueAtTime(isV8 ? 0.048 : 0.055, now + 0.04);
    motorGain.gain.setValueAtTime(isV8 ? 0.048 : 0.055, now + (isV8 ? 0.43 : 0.36));
    motorGain.gain.exponentialRampToValueAtTime(0.0001, now + (isV8 ? 0.56 : 0.47));
    motorOsc.connect(motorBp).connect(motorGain).connect(this.masterGain);
    motorOsc.start(now);
    motorOsc.stop(now + (isV8 ? 0.58 : 0.49));

    // 2. Rhythmic compression chugs (heavier & slightly slower on 4.8L V8)
    const chugOffsets = isV8 ? [0.02, 0.155, 0.295, 0.43] : [0.02, 0.13, 0.24, 0.345];
    chugOffsets.forEach((off, i) => {
      const t = now + off;
      const thump = this.ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime((isV8 ? 72 : 88) + i * (isV8 ? 5 : 7), t);
      thump.frequency.exponentialRampToValueAtTime(isV8 ? 31 : 38, t + (isV8 ? 0.115 : 0.095));
      const thumpGain = this.ctx.createGain();
      thumpGain.gain.setValueAtTime(0.0001, t);
      thumpGain.gain.linearRampToValueAtTime(isV8 ? 0.38 : 0.30, t + 0.015);
      thumpGain.gain.exponentialRampToValueAtTime(0.0001, t + (isV8 ? 0.125 : 0.105));
      thump.connect(thumpGain).connect(this.masterGain);
      thump.start(t);
      thump.stop(t + (isV8 ? 0.135 : 0.115));

      const chuff = this.ctx.createBufferSource();
      chuff.buffer = this.noiseBuf;
      const chuffBp = this.ctx.createBiquadFilter();
      chuffBp.type = 'bandpass';
      chuffBp.frequency.value = (isV8 ? 220 : 300) + i * 30;
      chuffBp.Q.value = 1.6;
      const chuffGain = this.ctx.createGain();
      chuffGain.gain.setValueAtTime(0.0001, t);
      chuffGain.gain.linearRampToValueAtTime(isV8 ? 0.19 : 0.16, t + 0.02);
      chuffGain.gain.exponentialRampToValueAtTime(0.0001, t + (isV8 ? 0.11 : 0.09));
      chuff.connect(chuffBp).connect(chuffGain).connect(this.masterGain);
      chuff.start(t, Math.random() * 1.1, 0.12);
    });

    // 3. Cold-start combustion catch bark
    const catchT = now + (isV8 ? 0.51 : 0.43);
    const bark = this.ctx.createBufferSource();
    bark.buffer = this.noiseBuf;
    const barkLp = this.ctx.createBiquadFilter();
    barkLp.type = 'lowpass';
    barkLp.frequency.setValueAtTime(isV8 ? 520 : 680, catchT);
    barkLp.frequency.exponentialRampToValueAtTime(isV8 ? 115 : 170, catchT + 0.40);
    const barkGain = this.ctx.createGain();
    barkGain.gain.setValueAtTime(0.0001, catchT);
    barkGain.gain.linearRampToValueAtTime(isV8 ? 0.56 : 0.48, catchT + 0.026);
    barkGain.gain.exponentialRampToValueAtTime(0.0001, catchT + 0.44);
    bark.connect(barkLp).connect(barkGain).connect(this.masterGain);
    bark.start(catchT, 0.12, 0.46);

    if (isV8) {
      // Extra low-end chest boom on V8 ignition catch
      const boom = this.ctx.createOscillator();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(98, catchT);
      boom.frequency.exponentialRampToValueAtTime(40, catchT + 0.28);
      const boomGain = this.ctx.createGain();
      boomGain.gain.setValueAtTime(0.0001, catchT);
      boomGain.gain.linearRampToValueAtTime(0.45, catchT + 0.02);
      boomGain.gain.exponentialRampToValueAtTime(0.0001, catchT + 0.30);
      boom.connect(boomGain).connect(this.masterGain);
      boom.start(catchT);
      boom.stop(catchT + 0.32);
    }
  }

  startSynthRig(withIgnition = false) {
    if (!this.ctx || !this.enabled) return;
    this.ensureSynthAssets();
    this.stopSynthRig(0.08);

    const type = this.profile.synth;
    if (type === 'v8-na') {
      this.startV8Rig(withIgnition);
    } else {
      this.startV12Rig(withIgnition);
    }
  }

  startV8Rig(withIgnition = false) {
    const now = this.ctx.currentTime;
    const rigGain = this.ctx.createGain();
    rigGain.gain.setValueAtTime(0.0001, now);

    if (withIgnition) {
      this.playStarterCrank(now, 'v8-na');
      this.synthIgnitionStart = now;
      this.synthIgnitionUntil = now + 1.85;
      rigGain.gain.setValueAtTime(0.0001, now + 0.48);
      rigGain.gain.linearRampToValueAtTime(1.26, now + 0.60);
      rigGain.gain.linearRampToValueAtTime(0.95, now + 1.35);
    } else {
      this.synthIgnitionUntil = 0;
      rigGain.gain.linearRampToValueAtTime(0.95, now + 0.28);
    }

    const preDriveGain = this.ctx.createGain();
    preDriveGain.gain.value = 0.72;

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.v8DistCurve;
    shaper.oversample = '2x';

    // Deep 4.8L V8 exhaust chest + muscular mid-bark
    const chestPeak = this.ctx.createBiquadFilter();
    chestPeak.type = 'peaking';
    chestPeak.frequency.value = 135;
    chestPeak.Q.value = 1.05;
    chestPeak.gain.value = 7.5;

    const growlPeak = this.ctx.createBiquadFilter();
    growlPeak.type = 'peaking';
    growlPeak.frequency.value = 620;
    growlPeak.Q.value = 1.4;
    growlPeak.gain.value = 4.5;

    // 2nd crank order deep sub-rumble (fireHz * 0.5)
    const subOsc = this.ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.value = 24;
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.64;

    // 3rd crank order cross-plane V8 burble (fireHz * 0.75) — signature uneven V8 chop
    const crossOsc = this.ctx.createOscillator();
    crossOsc.type = 'sawtooth';
    crossOsc.frequency.value = 36;
    const crossLp = this.ctx.createBiquadFilter();
    crossLp.type = 'lowpass';
    crossLp.frequency.value = 260;
    crossLp.Q.value = 1.2;
    const crossGain = this.ctx.createGain();
    crossGain.gain.value = 0.44;

    // Dual cross-plane V8 cylinder banks (4th crank order = RPM / 15)
    const bankLOsc = this.ctx.createOscillator();
    bankLOsc.setPeriodicWave(this.v8Wave);
    bankLOsc.frequency.value = 48;
    const bankLGain = this.ctx.createGain();
    bankLGain.gain.value = 0.56;

    const bankROsc = this.ctx.createOscillator();
    bankROsc.setPeriodicWave(this.v8Wave);
    bankROsc.frequency.value = 48.38;
    const bankRGain = this.ctx.createGain();
    bankRGain.gain.value = 0.54;

    // 8th crank order NA V8 roar layer (builds smoothly with RPM)
    const roarOsc = this.ctx.createOscillator();
    roarOsc.type = 'sawtooth';
    roarOsc.frequency.value = 96;
    const roarBp = this.ctx.createBiquadFilter();
    roarBp.type = 'bandpass';
    roarBp.frequency.value = 380;
    roarBp.Q.value = 1.3;
    const roarGain = this.ctx.createGain();
    roarGain.gain.value = 0.06;

    // Combustion turbulence FM grit
    const roughNoiseSrc = this.ctx.createBufferSource();
    roughNoiseSrc.buffer = this.noiseBuf;
    roughNoiseSrc.loop = true;
    const roughLp = this.ctx.createBiquadFilter();
    roughLp.type = 'lowpass';
    roughLp.frequency.value = 42;
    const roughDepthL = this.ctx.createGain();
    roughDepthL.gain.value = 34;
    const roughDepthR = this.ctx.createGain();
    roughDepthR.gain.value = -28;

    // Lumpy 1st-order cross-plane idle chop (12 Hz at 720 RPM idle)
    const crankLfo = this.ctx.createOscillator();
    crankLfo.type = 'sine';
    crankLfo.frequency.value = 12;
    const crankDepth = this.ctx.createGain();
    crankDepth.gain.value = 0.11;

    // Quad-tailpipe exhaust gas rasp
    const raspSrc = this.ctx.createBufferSource();
    raspSrc.buffer = this.noiseBuf;
    raspSrc.loop = true;
    const raspBp = this.ctx.createBiquadFilter();
    raspBp.type = 'bandpass';
    raspBp.frequency.value = 180;
    raspBp.Q.value = 1.3;
    const raspGain = this.ctx.createGain();
    raspGain.gain.value = 0.17;

    subOsc.connect(subGain).connect(preDriveGain);
    crossOsc.connect(crossLp).connect(crossGain).connect(preDriveGain);
    bankLOsc.connect(bankLGain).connect(preDriveGain);
    bankROsc.connect(bankRGain).connect(preDriveGain);
    roarOsc.connect(roarBp).connect(roarGain).connect(preDriveGain);
    raspSrc.connect(raspBp).connect(raspGain).connect(preDriveGain);

    roughNoiseSrc.connect(roughLp);
    roughLp.connect(roughDepthL).connect(bankLOsc.detune);
    roughLp.connect(roughDepthR).connect(bankROsc.detune);
    crankLfo.connect(crankDepth).connect(preDriveGain.gain);

    preDriveGain.connect(shaper).connect(chestPeak).connect(growlPeak).connect(rigGain);
    rigGain.connect(this.filter);

    const sources = [subOsc, crossOsc, bankLOsc, bankROsc, roarOsc, roughNoiseSrc, crankLfo, raspSrc];
    sources.forEach((s) => s.start(now));

    this.synthBoost = 0;
    this.lastSynthNorm = 0;
    this.lastSynthTime = now;
    this.synthRig = {
      type: 'v8-na',
      rigGain,
      preDriveGain,
      growlPeak,
      subOsc,
      subGain,
      crossOsc,
      crossLp,
      crossGain,
      bankLOsc,
      bankROsc,
      roarOsc,
      roarBp,
      roarGain,
      roughLp,
      roughDepthL,
      roughDepthR,
      crankLfo,
      crankDepth,
      raspBp,
      raspGain,
      sources
    };
  }

  startV12Rig(withIgnition = false) {
    const now = this.ctx.currentTime;
    const rigGain = this.ctx.createGain();
    rigGain.gain.setValueAtTime(0.0001, now);

    if (withIgnition) {
      this.playStarterCrank(now, 'v12-biturbo');
      this.synthIgnitionStart = now;
      this.synthIgnitionUntil = now + 1.65;
      rigGain.gain.setValueAtTime(0.0001, now + 0.40);
      rigGain.gain.linearRampToValueAtTime(1.18, now + 0.51);
      rigGain.gain.linearRampToValueAtTime(0.92, now + 1.15);
    } else {
      this.synthIgnitionUntil = 0;
      rigGain.gain.linearRampToValueAtTime(0.92, now + 0.28);
    }

    const preDriveGain = this.ctx.createGain();
    preDriveGain.gain.value = 0.68;

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.distCurve;
    shaper.oversample = '2x';

    const bodyPeak = this.ctx.createBiquadFilter();
    bodyPeak.type = 'peaking';
    bodyPeak.frequency.value = 250;
    bodyPeak.Q.value = 1.1;
    bodyPeak.gain.value = 7.0;

    const titaniumPeak = this.ctx.createBiquadFilter();
    titaniumPeak.type = 'peaking';
    titaniumPeak.frequency.value = 1320;
    titaniumPeak.Q.value = 1.8;
    titaniumPeak.gain.value = 4.5;

    const subOsc = this.ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.value = 44;
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.58;

    const bankLOsc = this.ctx.createOscillator();
    bankLOsc.setPeriodicWave(this.v12Wave);
    bankLOsc.frequency.value = 88;
    const bankLGain = this.ctx.createGain();
    bankLGain.gain.value = 0.52;

    const bankROsc = this.ctx.createOscillator();
    bankROsc.setPeriodicWave(this.v12Wave);
    bankROsc.frequency.value = 88.5;
    const bankRGain = this.ctx.createGain();
    bankRGain.gain.value = 0.50;

    const howlOsc = this.ctx.createOscillator();
    howlOsc.type = 'sawtooth';
    howlOsc.frequency.value = 176;
    const howlBp = this.ctx.createBiquadFilter();
    howlBp.type = 'bandpass';
    howlBp.frequency.value = 580;
    howlBp.Q.value = 1.8;
    const howlGain = this.ctx.createGain();
    howlGain.gain.value = 0.03;

    const roughNoiseSrc = this.ctx.createBufferSource();
    roughNoiseSrc.buffer = this.noiseBuf;
    roughNoiseSrc.loop = true;
    const roughLp = this.ctx.createBiquadFilter();
    roughLp.type = 'lowpass';
    roughLp.frequency.value = 52;
    const roughDepthL = this.ctx.createGain();
    roughDepthL.gain.value = 26;
    const roughDepthR = this.ctx.createGain();
    roughDepthR.gain.value = -22;

    const crankLfo = this.ctx.createOscillator();
    crankLfo.type = 'sine';
    crankLfo.frequency.value = 14.5;
    const crankDepth = this.ctx.createGain();
    crankDepth.gain.value = 0.055;

    const raspSrc = this.ctx.createBufferSource();
    raspSrc.buffer = this.noiseBuf;
    raspSrc.loop = true;
    const raspBp = this.ctx.createBiquadFilter();
    raspBp.type = 'bandpass';
    raspBp.frequency.value = 220;
    raspBp.Q.value = 1.4;
    const raspGain = this.ctx.createGain();
    raspGain.gain.value = 0.16;

    const turboAirSrc = this.ctx.createBufferSource();
    turboAirSrc.buffer = this.noiseBuf;
    turboAirSrc.loop = true;
    const turboAirBp = this.ctx.createBiquadFilter();
    turboAirBp.type = 'bandpass';
    turboAirBp.frequency.value = 2400;
    turboAirBp.Q.value = 7.5;
    const turboAirGain = this.ctx.createGain();
    turboAirGain.gain.value = 0.0001;

    const turboOsc = this.ctx.createOscillator();
    turboOsc.type = 'sine';
    turboOsc.frequency.value = 1950;
    const turboOscGain = this.ctx.createGain();
    turboOscGain.gain.value = 0.0001;

    subOsc.connect(subGain).connect(preDriveGain);
    bankLOsc.connect(bankLGain).connect(preDriveGain);
    bankROsc.connect(bankRGain).connect(preDriveGain);
    howlOsc.connect(howlBp).connect(howlGain).connect(preDriveGain);
    raspSrc.connect(raspBp).connect(raspGain).connect(preDriveGain);

    roughNoiseSrc.connect(roughLp);
    roughLp.connect(roughDepthL).connect(bankLOsc.detune);
    roughLp.connect(roughDepthR).connect(bankROsc.detune);
    crankLfo.connect(crankDepth).connect(preDriveGain.gain);

    preDriveGain.connect(shaper).connect(bodyPeak).connect(titaniumPeak).connect(rigGain);
    turboAirSrc.connect(turboAirBp).connect(turboAirGain).connect(rigGain);
    turboOsc.connect(turboOscGain).connect(rigGain);
    rigGain.connect(this.filter);

    const sources = [
      subOsc, bankLOsc, bankROsc, howlOsc,
      roughNoiseSrc, crankLfo, raspSrc, turboAirSrc, turboOsc
    ];
    sources.forEach((s) => s.start(now));

    this.synthBoost = 0;
    this.lastSynthNorm = 0;
    this.lastSynthTime = now;
    this.synthRig = {
      type: 'v12-biturbo',
      rigGain,
      preDriveGain,
      titaniumPeak,
      subOsc,
      subGain,
      bankLOsc,
      bankROsc,
      howlOsc,
      howlBp,
      howlGain,
      roughLp,
      roughDepthL,
      roughDepthR,
      crankLfo,
      crankDepth,
      raspBp,
      raspGain,
      turboAirBp,
      turboAirGain,
      turboOsc,
      turboOscGain,
      sources
    };
  }

  stopSynthRig(fadeSec = 0.25) {
    const rig = this.synthRig;
    if (!rig || !this.ctx) return;
    this.synthRig = null;
    this.synthIgnitionUntil = 0;

    const now = this.ctx.currentTime;
    const safeFade = Math.max(0.05, fadeSec);
    try {
      rig.rigGain.gain.cancelScheduledValues(now);
      rig.rigGain.gain.setValueAtTime(Math.max(0.0001, rig.rigGain.gain.value), now);
      rig.rigGain.gain.linearRampToValueAtTime(0.0001, now + safeFade);
    } catch {}

    window.setTimeout(() => {
      rig.sources.forEach((s) => {
        try { s.stop(); } catch {}
        try { s.disconnect(); } catch {}
      });
      try { rig.rigGain.disconnect(); } catch {}
    }, (safeFade + 0.08) * 1000);
  }

  triggerV8Overrun(level) {
    if (!this.ctx || !this.noiseBuf || !this.enabled) return;
    const now = this.ctx.currentTime;
    // Deep naturally aspirated V8 exhaust burbles & crackle pops (no turbo BOV)
    const popCount = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < popCount; i++) {
      const t = now + 0.06 + i * (0.075 + Math.random() * 0.07);
      const popSrc = this.ctx.createBufferSource();
      popSrc.buffer = this.noiseBuf;
      const popBp = this.ctx.createBiquadFilter();
      popBp.type = 'bandpass';
      popBp.frequency.value = 115 + Math.random() * 145;
      popBp.Q.value = 1.4;
      const popGain = this.ctx.createGain();
      const popAmp = (0.24 + Math.random() * 0.18) * Math.min(1, level + 0.25);
      popGain.gain.setValueAtTime(0.0001, t);
      popGain.gain.linearRampToValueAtTime(popAmp, t + 0.009);
      popGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
      popSrc.connect(popBp).connect(popGain).connect(this.masterGain);
      popSrc.start(t, Math.random() * 1.2, 0.11);

      if (i === 0 || i === 2) {
        const thud = this.ctx.createOscillator();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(92, t);
        thud.frequency.exponentialRampToValueAtTime(38, t + 0.07);
        const thudGain = this.ctx.createGain();
        thudGain.gain.setValueAtTime(0.0001, t);
        thudGain.gain.linearRampToValueAtTime(0.22 * level, t + 0.008);
        thudGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
        thud.connect(thudGain).connect(this.masterGain);
        thud.start(t);
        thud.stop(t + 0.085);
      }
    }
  }

  triggerBovAndPops(boostLevel) {
    if (!this.ctx || !this.noiseBuf || !this.enabled) return;
    const now = this.ctx.currentTime;

    const bovSrc = this.ctx.createBufferSource();
    bovSrc.buffer = this.noiseBuf;
    bovSrc.loop = true;

    const bovBp = this.ctx.createBiquadFilter();
    bovBp.type = 'bandpass';
    bovBp.frequency.setValueAtTime(4200, now);
    bovBp.frequency.exponentialRampToValueAtTime(1450, now + 0.44);
    bovBp.Q.value = 3.0;

    const bovGain = this.ctx.createGain();
    const peak = Math.min(0.24, 0.10 + boostLevel * 0.15);
    bovGain.gain.setValueAtTime(0.0001, now);
    bovGain.gain.linearRampToValueAtTime(peak, now + 0.03);
    bovGain.gain.linearRampToValueAtTime(peak * 0.32, now + 0.11);
    bovGain.gain.linearRampToValueAtTime(peak * 0.72, now + 0.17);
    bovGain.gain.linearRampToValueAtTime(peak * 0.24, now + 0.25);
    bovGain.gain.linearRampToValueAtTime(peak * 0.46, now + 0.31);
    bovGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

    bovSrc.connect(bovBp).connect(bovGain).connect(this.masterGain);
    bovSrc.start(now);
    bovSrc.stop(now + 0.48);

    const popCount = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < popCount; i++) {
      const t = now + 0.07 + i * (0.065 + Math.random() * 0.06);
      const popSrc = this.ctx.createBufferSource();
      popSrc.buffer = this.noiseBuf;
      const popBp = this.ctx.createBiquadFilter();
      popBp.type = 'bandpass';
      popBp.frequency.value = 170 + Math.random() * 230;
      popBp.Q.value = 1.5;
      const popGain = this.ctx.createGain();
      const popAmp = (0.19 + Math.random() * 0.15) * Math.min(1, boostLevel + 0.25);
      popGain.gain.setValueAtTime(0.0001, t);
      popGain.gain.linearRampToValueAtTime(popAmp, t + 0.008);
      popGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);

      popSrc.connect(popBp).connect(popGain).connect(this.masterGain);
      popSrc.start(t, Math.random() * 1.2, 0.09);
    }
  }

  updateSynth(rpm) {
    if (!this.ctx) return;
    if (!this.synthRig || this.synthRig.type !== this.profile.synth) {
      this.startSynthRig(false);
    }
    const rig = this.synthRig;
    if (!rig) return;

    const now = this.ctx.currentTime;
    const dt = Math.min(0.1, Math.max(0.004, now - (this.lastSynthTime || now)));
    this.lastSynthTime = now;
    const liveNorm = Math.min(1, Math.max(0, (rpm - 1800) / 6400));

    if (rig.type === 'v8-na') {
      let flareNorm = 0;
      if (now < this.synthIgnitionUntil) {
        const elapsed = now - this.synthIgnitionStart;
        if (elapsed < 0.49) {
          flareNorm = 0.0;
        } else if (elapsed < 0.70) {
          flareNorm = ((elapsed - 0.49) / 0.21) * 0.34;
        } else {
          const decay = Math.max(0, 1 - (elapsed - 0.70) / 1.15);
          flareNorm = decay * decay * 0.34;
        }
      }

      const effNorm = Math.max(liveNorm, flareNorm);
      // 4.8L V8 acoustic RPM: lumpy 720 RPM idle -> 7,100 RPM redline roar
      const effRpm = 720 + effNorm * 6380;
      const fireHz = effRpm / 15; // 4 pulses/rev (48 Hz -> 473 Hz)

      if (
        liveNorm < this.lastSynthNorm - 0.025 &&
        this.lastSynthNorm > 0.34 &&
        now > this.lastOverrunTime + 0.75
      ) {
        this.lastOverrunTime = now;
        this.triggerV8Overrun(this.lastSynthNorm);
      }
      this.lastSynthNorm = liveNorm;

      rig.subOsc.frequency.setTargetAtTime(Math.max(18, fireHz * 0.5), now, 0.03);
      rig.subGain.gain.setTargetAtTime(0.64 - effNorm * 0.28, now, 0.05);

      // Cross-plane 3rd-order burble prominent down low, blends into smooth roar up top
      rig.crossOsc.frequency.setTargetAtTime(Math.max(24, fireHz * 0.75), now, 0.03);
      rig.crossLp.frequency.setTargetAtTime(240 + effNorm * 950, now, 0.04);
      rig.crossGain.gain.setTargetAtTime(0.44 - effNorm * 0.24, now, 0.05);

      rig.bankLOsc.frequency.setTargetAtTime(fireHz, now, 0.028);
      rig.bankROsc.frequency.setTargetAtTime(fireHz * 1.0078, now, 0.028);

      // 8th-order NA V8 roar opens up progressively under load
      const roarCurve = Math.pow(effNorm, 1.25);
      rig.roarOsc.frequency.setTargetAtTime(fireHz * 1.995, now, 0.028);
      rig.roarBp.frequency.setTargetAtTime(360 + effNorm * 1850, now, 0.04);
      rig.roarGain.gain.setTargetAtTime(0.06 + roarCurve * 0.50, now, 0.04);

      rig.roughLp.frequency.setTargetAtTime(40 + effNorm * 85, now, 0.05);
      rig.roughDepthL.gain.setTargetAtTime(34 + effNorm * 42, now, 0.05);
      rig.roughDepthR.gain.setTargetAtTime(-(28 + effNorm * 38), now, 0.05);

      rig.crankLfo.frequency.setTargetAtTime(Math.max(8, fireHz * 0.25), now, 0.04);
      rig.crankDepth.gain.setTargetAtTime(0.11 - effNorm * 0.085, now, 0.06);

      rig.raspBp.frequency.setTargetAtTime(175 + effNorm * 960, now, 0.04);
      rig.raspGain.gain.setTargetAtTime(0.16 + effNorm * 0.24, now, 0.05);
      rig.preDriveGain.gain.setTargetAtTime(0.70 + effNorm * 1.05, now, 0.045);
      rig.growlPeak.gain.setTargetAtTime(4.0 + effNorm * 4.5, now, 0.05);

      const targetGain = (0.29 + effNorm * 0.34) * this.profile.gainScale;
      this.masterGain.gain.setTargetAtTime(targetGain, now, 0.05);

      const targetFreq = this.profile.idleFreq + Math.pow(effNorm, 0.8) * this.profile.revFreqSpan;
      this.filter.frequency.setTargetAtTime(targetFreq, now, 0.05);
      return;
    }

    // V12 BiTurbo update path (Pagani)
    let flareNorm = 0;
    if (now < this.synthIgnitionUntil) {
      const elapsed = now - this.synthIgnitionStart;
      if (elapsed < 0.41) {
        flareNorm = 0.0;
      } else if (elapsed < 0.60) {
        flareNorm = ((elapsed - 0.41) / 0.19) * 0.38;
      } else {
        const decay = Math.max(0, 1 - (elapsed - 0.60) / 1.05);
        flareNorm = decay * decay * 0.38;
      }
    }

    const effNorm = Math.max(liveNorm, flareNorm);
    const effRpm = 880 + effNorm * 6720;
    const fireHz = effRpm / 10;

    const boostTarget = Math.max(0, (liveNorm - 0.15) / 0.85);
    const boostRate = boostTarget > this.synthBoost ? 3.0 : 2.0;
    this.synthBoost += (boostTarget - this.synthBoost) * Math.min(1, dt * boostRate);

    if (
      liveNorm < this.lastSynthNorm - 0.022 &&
      this.synthBoost > 0.32 &&
      now > this.lastOverrunTime + 0.72
    ) {
      this.lastOverrunTime = now;
      this.triggerBovAndPops(this.synthBoost);
    }
    this.lastSynthNorm = liveNorm;

    rig.subOsc.frequency.setTargetAtTime(Math.max(20, fireHz * 0.5), now, 0.03);
    rig.subGain.gain.setTargetAtTime(0.58 - effNorm * 0.22, now, 0.05);

    rig.bankLOsc.frequency.setTargetAtTime(fireHz, now, 0.028);
    rig.bankROsc.frequency.setTargetAtTime(fireHz * 1.0056, now, 0.028);

    rig.roughLp.frequency.setTargetAtTime(48 + effNorm * 95, now, 0.05);
    rig.roughDepthL.gain.setTargetAtTime(24 + effNorm * 58, now, 0.05);
    rig.roughDepthR.gain.setTargetAtTime(-(20 + effNorm * 52), now, 0.05);
    rig.crankLfo.frequency.setTargetAtTime(Math.max(8, fireHz / 6), now, 0.04);
    rig.crankDepth.gain.setTargetAtTime(0.055 - effNorm * 0.04, now, 0.06);

    const howlCurve = Math.pow(Math.max(0, (effNorm - 0.16) / 0.84), 1.4);
    rig.howlOsc.frequency.setTargetAtTime(fireHz * 1.997, now, 0.028);
    rig.howlBp.frequency.setTargetAtTime(560 + effNorm * 2400, now, 0.04);
    rig.howlGain.gain.setTargetAtTime(0.03 + howlCurve * 0.54, now, 0.04);

    rig.raspBp.frequency.setTargetAtTime(220 + effNorm * 1250, now, 0.04);
    rig.raspGain.gain.setTargetAtTime(0.15 + effNorm * 0.26, now, 0.05);
    rig.preDriveGain.gain.setTargetAtTime(0.64 + effNorm * 1.04, now, 0.045);
    rig.titaniumPeak.gain.setTargetAtTime(4.0 + effNorm * 6.5, now, 0.05);

    rig.turboAirBp.frequency.setTargetAtTime(2400 + this.synthBoost * 3400, now, 0.05);
    rig.turboAirGain.gain.setTargetAtTime(0.0001 + Math.pow(this.synthBoost, 1.25) * 0.14, now, 0.06);
    rig.turboOsc.frequency.setTargetAtTime(1950 + this.synthBoost * 2450, now, 0.05);
    rig.turboOscGain.gain.setTargetAtTime(0.0001 + Math.pow(this.synthBoost, 1.6) * 0.022, now, 0.06);

    const targetGain = (0.28 + effNorm * 0.34) * this.profile.gainScale;
    this.masterGain.gain.setTargetAtTime(targetGain, now, 0.05);

    const lpfCurve = Math.pow(effNorm, 0.85);
    const targetFreq = this.profile.idleFreq + lpfCurve * this.profile.revFreqSpan;
    this.filter.frequency.setTargetAtTime(targetFreq, now, 0.05);
  }

  // ---------- Sample-Based Ignition & Loop Engine (W206) ----------
  playIgnition() {
    this.engineRunning = true;
    this.sessionId++;
    const mySession = this.sessionId;
    this.stopVoices(0.12);

    if (!this.enabled || !this.ctx) return;

    if (this.isSynthProfile()) {
      this.startSynthRig(true);
      return;
    }

    if (!this.startBuf || !this.loopBuf) {
      const targetCar = this.activeCarId;
      this.loadBank(targetCar)
        .then((bank) => {
          if (mySession !== this.sessionId || targetCar !== this.activeCarId || !this.engineRunning || !this.enabled) {
            return;
          }
          this.applyBank(bank);
          this.startIgnitionPlayback(mySession);
        })
        .catch((err) => console.error('EngineAudio ignition load error:', err));
      return;
    }

    this.startIgnitionPlayback(mySession);
  }

  startIgnitionPlayback(mySession) {
    if (!this.ctx || !this.startBuf || !this.loopBuf) return;

    this.igniting = true;
    const now = this.ctx.currentTime;
    const { start, end } = this.startBounds;
    const activeDur = Math.max(0.25, end - start);
    const blendDur = Math.min(0.55, activeDur * 0.32);

    this.filter.frequency.cancelScheduledValues(now);
    this.filter.frequency.setTargetAtTime(6800, now, 0.04);
    this.masterGain.gain.setTargetAtTime(0.42 * this.profile.gainScale, now, 0.02);

    const src = this.ctx.createBufferSource();
    src.buffer = this.startBuf;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(1.15, now + 0.03);

    src.connect(gain).connect(this.filter);
    src.start(now, start, activeDur + 0.08);
    this.startVoice = { src, gain };

    const handoffDelayMs = Math.max(120, (activeDur - blendDur) * 1000);
    this.handoffTimer = window.setTimeout(() => {
      if (mySession !== this.sessionId || !this.engineRunning || !this.enabled) return;
      this.igniting = false;

      if (this.startVoice) {
        const t = this.ctx.currentTime;
        const safeFade = Math.max(0.08, blendDur);
        try {
          this.startVoice.gain.gain.cancelScheduledValues(t);
          this.startVoice.gain.gain.setValueAtTime(Math.max(0.001, this.startVoice.gain.gain.value), t);
          this.startVoice.gain.gain.linearRampToValueAtTime(0.0001, t + safeFade);
        } catch {}
        const oldSrc = this.startVoice.src;
        window.setTimeout(() => {
          try { oldSrc.stop(); } catch {}
        }, (safeFade + 0.08) * 1000);
        this.startVoice = null;
      }

      this.startSeamlessLoop(blendDur);
    }, handoffDelayMs);
  }

  spawnLoopVoice(fadeInSec) {
    if (!this.ctx || !this.loopBuf) return null;
    const now = this.ctx.currentTime;
    const { start, end } = this.loopBounds;

    const src = this.ctx.createBufferSource();
    src.buffer = this.loopBuf;
    src.loop = true;
    src.loopStart = start;
    src.loopEnd = end;
    src.playbackRate.setValueAtTime(this.currentRate, now);

    const gain = this.ctx.createGain();
    const safeFade = Math.max(0.05, fadeInSec);
    try {
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.setValueCurveAtTime(FADE_IN_CURVE, now, safeFade);
    } catch {
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(1.0, now + safeFade);
    }

    src.connect(gain).connect(this.filter);
    src.start(now, start);

    const voice = {
      src,
      gain,
      cursor: start,
      fadingOut: false
    };

    this.voices.push(voice);
    this.lastTickCtxTime = now;
    return voice;
  }

  fadeOutVoice(voice, fadeOutSec) {
    if (!voice || voice.fadingOut || !this.ctx) return;
    voice.fadingOut = true;
    const now = this.ctx.currentTime;
    const safeFade = Math.max(0.05, fadeOutSec);

    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueCurveAtTime(FADE_OUT_CURVE, now, safeFade);
    } catch {
      voice.gain.gain.setValueAtTime(Math.max(0.001, voice.gain.gain.value), now);
      voice.gain.gain.linearRampToValueAtTime(0.0001, now + safeFade);
    }

    window.setTimeout(() => {
      try { voice.src.stop(); } catch {}
      try { voice.src.disconnect(); } catch {}
      try { voice.gain.disconnect(); } catch {}
      this.voices = this.voices.filter((v) => v !== voice);
    }, (safeFade + 0.08) * 1000);
  }

  startSeamlessLoop(fadeInSec = 0.45) {
    if (!this.enabled || !this.ctx || !this.loopBuf) return;
    const next = this.spawnLoopVoice(fadeInSec);
    this.primaryVoice = next;
  }

  checkCrossfade() {
    if (!this.primaryVoice || !this.ctx || !this.loopBuf) return;
    const now = this.ctx.currentTime;
    const elapsed = Math.max(0, Math.min(0.25, now - this.lastTickCtxTime));
    this.lastTickCtxTime = now;

    this.primaryVoice.cursor += elapsed * this.currentRate;

    const { start, end } = this.loopBounds;
    const activeLen = Math.max(0.25, end - start);
    const xfadeBufSec = Math.min(0.48, activeLen * 0.34);

    if (this.primaryVoice.cursor >= end - xfadeBufSec) {
      const remainingBuf = Math.max(0.06, end - this.primaryVoice.cursor);
      const realFadeSec = Math.max(0.08, Math.min(0.55, remainingBuf / Math.max(0.35, this.currentRate)));
      const outgoing = this.primaryVoice;
      const incoming = this.spawnLoopVoice(realFadeSec);
      this.fadeOutVoice(outgoing, realFadeSec);
      this.primaryVoice = incoming;
    }
  }

  update(rpm, engineOn) {
    if (!this.enabled || !this.ctx || !engineOn) return;

    if (this.isSynthProfile()) {
      this.updateSynth(rpm);
      return;
    }

    const norm = Math.min(1, Math.max(0, (rpm - 1800) / 6400));
    this.currentRate = this.profile.idleRate + norm * this.profile.revSpan;

    const now = this.ctx.currentTime;
    this.voices.forEach((v) => {
      v.src.playbackRate.setTargetAtTime(this.currentRate, now, 0.045);
    });

    const targetGain = (0.30 + norm * 0.34) * this.profile.gainScale;
    this.masterGain.gain.setTargetAtTime(targetGain, now, 0.06);

    if (!this.igniting) {
      const targetFreq = this.profile.idleFreq + norm * this.profile.revFreqSpan;
      this.filter.frequency.setTargetAtTime(targetFreq, now, 0.07);
    }

    if (this.primaryVoice) {
      this.checkCrossfade();
    }
  }

  stopVoices(fadeSec = 0.35) {
    if (this.handoffTimer) {
      clearTimeout(this.handoffTimer);
      this.handoffTimer = null;
    }
    this.igniting = false;
    this.stopSynthRig(fadeSec);

    if (this.startVoice && this.ctx) {
      const sv = this.startVoice;
      const now = this.ctx.currentTime;
      try {
        sv.gain.gain.cancelScheduledValues(now);
        sv.gain.gain.setValueAtTime(Math.max(0.001, sv.gain.gain.value), now);
        sv.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      } catch {}
      window.setTimeout(() => { try { sv.src.stop(); } catch {} }, (fadeSec + 0.06) * 1000);
      this.startVoice = null;
    }

    const toStop = [...this.voices];
    this.primaryVoice = null;
    toStop.forEach((v) => this.fadeOutVoice(v, fadeSec));
  }

  stop() {
    this.engineRunning = false;
    this.sessionId++;
    this.stopVoices(0.35);
  }
}
