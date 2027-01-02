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
    idleFreq: 3400,
    revFreqSpan: 6800,
    gainScale: 1.95
  },
  pagani: {
    synth: 'v12-biturbo',
    idleRate: 1.0,
    revSpan: 1.0,
    idleFreq: 940,
    revFreqSpan: 5900,
    gainScale: 1.50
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
    1.0, 0.76, 0.54, 0.36, 0.24, 0.18, 0.12, 0.085, 0.055, 0.04, 0.026, 0.018
  ]);
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

function createV8Wave(ctx) {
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

function normalizeAudioBuffer(buffer, targetRms = 0.26) {
  const chCount = buffer.numberOfChannels;
  let sumSq = 0, count = 0;
  for (let c = 0; c < chCount; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < d.length; i += 2) {
      const v = d[i];
      if (Math.abs(v) > 0.008) { sumSq += v * v; count++; }
    }
  }
  if (count < 64) return buffer;
  const rms = Math.sqrt(sumSq / count);
  if (rms < 1e-4) return buffer;
  const gain = Math.min(9.5, Math.max(0.6, targetRms / rms));
  for (let c = 0; c < chCount; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < d.length; i++) {
      d[i] = Math.tanh(d[i] * gain * 1.12) * 0.94;
    }
  }
  return buffer;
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
      normalizeAudioBuffer(sBuf, 0.28);
      normalizeAudioBuffer(lBuf, 0.26);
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
    this.sessionId++;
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

    // 1. Subtle electric starter pinion whine
    const motorOsc = this.ctx.createOscillator();
    motorOsc.type = 'triangle';
    motorOsc.frequency.setValueAtTime(isV8 ? 820 : 1020, now);
    motorOsc.frequency.linearRampToValueAtTime(isV8 ? 980 : 1220, now + (isV8 ? 0.52 : 0.39));
    const motorBp = this.ctx.createBiquadFilter();
    motorBp.type = 'bandpass';
    motorBp.frequency.value = isV8 ? 900 : 1120;
    motorBp.Q.value = 5.5;
    const motorGain = this.ctx.createGain();
    motorGain.gain.setValueAtTime(0.0001, now);
    motorGain.gain.linearRampToValueAtTime(isV8 ? 0.045 : 0.036, now + 0.035);
    motorGain.gain.setValueAtTime(isV8 ? 0.045 : 0.036, now + (isV8 ? 0.43 : 0.31));
    motorGain.gain.exponentialRampToValueAtTime(0.0001, now + (isV8 ? 0.55 : 0.42));
    motorOsc.connect(motorBp).connect(motorGain).connect(this.masterGain);
    motorOsc.start(now);
    motorOsc.stop(now + (isV8 ? 0.57 : 0.44));

    // 2. Rhythmic compression chugs (heavier/slower on 4.8L V8, quicker/tighter on 6.0L V12)
    const chugOffsets = isV8 ? [0.02, 0.155, 0.295, 0.43] : [0.02, 0.115, 0.21, 0.305];
    chugOffsets.forEach((off, i) => {
      const t = now + off;
      const thump = this.ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime((isV8 ? 72 : 94) + i * (isV8 ? 5 : 6), t);
      thump.frequency.exponentialRampToValueAtTime(isV8 ? 31 : 42, t + (isV8 ? 0.115 : 0.085));
      const thumpGain = this.ctx.createGain();
      thumpGain.gain.setValueAtTime(0.0001, t);
      thumpGain.gain.linearRampToValueAtTime(isV8 ? 0.38 : 0.30, t + 0.014);
      thumpGain.gain.exponentialRampToValueAtTime(0.0001, t + (isV8 ? 0.125 : 0.095));
      thump.connect(thumpGain).connect(this.masterGain);
      thump.start(t);
      thump.stop(t + (isV8 ? 0.135 : 0.105));

      const chuff = this.ctx.createBufferSource();
      chuff.buffer = this.noiseBuf;
      const chuffBp = this.ctx.createBiquadFilter();
      chuffBp.type = 'bandpass';
      chuffBp.frequency.value = (isV8 ? 220 : 320) + i * 32;
      chuffBp.Q.value = 1.6;
      const chuffGain = this.ctx.createGain();
      chuffGain.gain.setValueAtTime(0.0001, t);
      chuffGain.gain.linearRampToValueAtTime(isV8 ? 0.19 : 0.15, t + 0.018);
      chuffGain.gain.exponentialRampToValueAtTime(0.0001, t + (isV8 ? 0.11 : 0.08));
      chuff.connect(chuffBp).connect(chuffGain).connect(this.masterGain);
      chuff.start(t, Math.random() * 1.1, 0.12);
    });

    // 3. Cold-start combustion catch bark + chest punch
    const catchT = now + (isV8 ? 0.51 : 0.385);
    const bark = this.ctx.createBufferSource();
    bark.buffer = this.noiseBuf;
    const barkLp = this.ctx.createBiquadFilter();
    barkLp.type = 'lowpass';
    barkLp.frequency.setValueAtTime(isV8 ? 520 : 760, catchT);
    barkLp.frequency.exponentialRampToValueAtTime(isV8 ? 115 : 190, catchT + 0.38);
    const barkGain = this.ctx.createGain();
    barkGain.gain.setValueAtTime(0.0001, catchT);
    barkGain.gain.linearRampToValueAtTime(isV8 ? 0.56 : 0.46, catchT + 0.024);
    barkGain.gain.exponentialRampToValueAtTime(0.0001, catchT + 0.42);
    bark.connect(barkLp).connect(barkGain).connect(this.masterGain);
    bark.start(catchT, 0.12, 0.44);

    const boom = this.ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(isV8 ? 98 : 118, catchT);
    boom.frequency.exponentialRampToValueAtTime(isV8 ? 40 : 52, catchT + (isV8 ? 0.28 : 0.22));
    const boomGain = this.ctx.createGain();
    boomGain.gain.setValueAtTime(0.0001, catchT);
    boomGain.gain.linearRampToValueAtTime(isV8 ? 0.45 : 0.38, catchT + 0.018);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, catchT + (isV8 ? 0.30 : 0.24));
    boom.connect(boomGain).connect(this.masterGain);
    boom.start(catchT);
    boom.stop(catchT + 0.32);
  }

  startSynthRig(withIgnition = false) {
    if (!this.ctx || !this.enabled) return;
    this.ensureSynthAssets();
    this.stopSynthRig(0.08);

    const now = this.ctx.currentTime;
    try {
      this.filter.frequency.cancelScheduledValues(now);
      this.filter.frequency.setTargetAtTime(this.profile.idleFreq, now, 0.04);
    } catch {}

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

    const subOsc = this.ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.value = 24;
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.64;

    const crossOsc = this.ctx.createOscillator();
    crossOsc.type = 'sawtooth';
    crossOsc.frequency.value = 36;
    const crossLp = this.ctx.createBiquadFilter();
    crossLp.type = 'lowpass';
    crossLp.frequency.value = 260;
    crossLp.Q.value = 1.2;
    const crossGain = this.ctx.createGain();
    crossGain.gain.value = 0.44;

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

    const roarOsc = this.ctx.createOscillator();
    roarOsc.type = 'sawtooth';
    roarOsc.frequency.value = 96;
    const roarBp = this.ctx.createBiquadFilter();
    roarBp.type = 'bandpass';
    roarBp.frequency.value = 380;
    roarBp.Q.value = 1.3;
    const roarGain = this.ctx.createGain();
    roarGain.gain.value = 0.06;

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

    const crankLfo = this.ctx.createOscillator();
    crankLfo.type = 'sine';
    crankLfo.frequency.value = 12;
    const crankDepth = this.ctx.createGain();
    crankDepth.gain.value = 0.11;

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
      this.synthIgnitionUntil = now + 1.58;
      rigGain.gain.setValueAtTime(0.0001, now + 0.36);
      rigGain.gain.linearRampToValueAtTime(1.20, now + 0.46);
      rigGain.gain.linearRampToValueAtTime(0.93, now + 1.08);
    } else {
      this.synthIgnitionUntil = 0;
      rigGain.gain.linearRampToValueAtTime(0.93, now + 0.28);
    }

    const preDriveGain = this.ctx.createGain();
    preDriveGain.gain.value = 0.68;

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.distCurve;
    shaper.oversample = '2x';

    const bodyPeak = this.ctx.createBiquadFilter();
    bodyPeak.type = 'peaking';
    bodyPeak.frequency.value = 240;
    bodyPeak.Q.value = 1.1;
    bodyPeak.gain.value = 7.0;

    // Mid-range Italian V12 exhaust body formant so revs transition smoothly into scream
    const midPeak = this.ctx.createBiquadFilter();
    midPeak.type = 'peaking';
    midPeak.frequency.value = 780;
    midPeak.Q.value = 1.5;
    midPeak.gain.value = 4.2;

    const titaniumPeak = this.ctx.createBiquadFilter();
    titaniumPeak.type = 'peaking';
    titaniumPeak.frequency.value = 1360;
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

    preDriveGain.connect(shaper).connect(bodyPeak).connect(midPeak).connect(titaniumPeak).connect(rigGain);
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

  spindownSynthRig() {
    const rig = this.synthRig;
    if (!rig || !this.ctx) return;
    this.synthRig = null;
    this.synthIgnitionUntil = 0;

    const now = this.ctx.currentTime;
    const isV8 = rig.type === 'v8-na';
    const dropDur = isV8 ? 0.44 : 0.34;

    const dropFreq = (osc, mult, minHz, dur = dropDur) => {
      if (!osc) return;
      try {
        const cur = Math.max(minHz + 4, osc.frequency.value);
        osc.frequency.cancelScheduledValues(now);
        osc.frequency.setValueAtTime(cur, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(minHz, cur * mult), now + dur);
      } catch {}
    };

    dropFreq(rig.bankLOsc, 0.22, 14);
    dropFreq(rig.bankROsc, 0.22, 14);
    dropFreq(rig.subOsc, 0.24, 11);
    if (rig.crossOsc) dropFreq(rig.crossOsc, 0.20, 12);
    if (rig.roarOsc) dropFreq(rig.roarOsc, 0.22, 22, 0.22);
    if (rig.howlOsc) dropFreq(rig.howlOsc, 0.22, 28, 0.20);

    // Cut high-harmonic roar/howl immediately as ignition spark stops
    const highGain = rig.roarGain || rig.howlGain;
    if (highGain) {
      try {
        highGain.gain.cancelScheduledValues(now);
        highGain.gain.setValueAtTime(Math.max(0.0001, highGain.gain.value), now);
        highGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      } catch {}
    }

    try {
      this.filter.frequency.cancelScheduledValues(now);
      this.filter.frequency.setValueAtTime(Math.max(220, this.filter.frequency.value), now);
      this.filter.frequency.exponentialRampToValueAtTime(160, now + dropDur);
    } catch {}

    try {
      const startG = Math.max(0.0001, rig.rigGain.gain.value);
      rig.rigGain.gain.cancelScheduledValues(now);
      rig.rigGain.gain.setValueAtTime(startG, now);
      rig.rigGain.gain.linearRampToValueAtTime(startG * 0.62, now + 0.11);
      rig.rigGain.gain.exponentialRampToValueAtTime(0.0001, now + dropDur + 0.04);
    } catch {}

    window.setTimeout(() => {
      rig.sources.forEach((s) => {
        try { s.stop(); } catch {}
        try { s.disconnect(); } catch {}
      });
      try { rig.rigGain.disconnect(); } catch {}
    }, (dropDur + 0.14) * 1000);
  }

  playShutdown(mySession) {
    if (this.handoffTimer) {
      clearTimeout(this.handoffTimer);
      this.handoffTimer = null;
    }
    this.igniting = false;
    if (!this.ctx || !this.enabled) return;
    this.ensureSynthAssets();

    const now = this.ctx.currentTime;
    const carId = this.activeCarId;
    const isV8 = carId === 'panamera';
    const isV12 = carId === 'pagani';
    const hasTurbo = isV12 || carId === 'w206';

    // 1. Spin down currently running engine voice (instead of flat fade-out)
    if (this.startVoice) {
      const sv = this.startVoice;
      try {
        sv.gain.gain.cancelScheduledValues(now);
        sv.gain.gain.setValueAtTime(Math.max(0.001, sv.gain.gain.value), now);
        sv.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      } catch {}
      window.setTimeout(() => { try { sv.src.stop(); } catch {} }, 230);
      this.startVoice = null;
    }

    if (this.isSynthProfile() && this.synthRig) {
      this.spindownSynthRig();
    } else {
      const toStop = [...this.voices];
      this.primaryVoice = null;
      const sampleDrop = 0.38;
      try {
        this.filter.frequency.cancelScheduledValues(now);
        this.filter.frequency.setValueAtTime(Math.max(260, this.filter.frequency.value), now);
        this.filter.frequency.exponentialRampToValueAtTime(210, now + sampleDrop);
      } catch {}
      toStop.forEach((v) => {
        if (!v || v.fadingOut) return;
        v.fadingOut = true;
        try {
          const curRate = Math.max(0.45, v.src.playbackRate.value || this.currentRate);
          v.src.playbackRate.cancelScheduledValues(now);
          v.src.playbackRate.setValueAtTime(curRate, now);
          v.src.playbackRate.exponentialRampToValueAtTime(0.30, now + sampleDrop);

          const curG = Math.max(0.001, v.gain.gain.value);
          v.gain.gain.cancelScheduledValues(now);
          v.gain.gain.setValueAtTime(curG, now);
          v.gain.gain.exponentialRampToValueAtTime(0.0001, now + sampleDrop + 0.04);
        } catch {}
        window.setTimeout(() => {
          try { v.src.stop(); } catch {}
          try { v.src.disconnect(); } catch {}
          try { v.gain.disconnect(); } catch {}
          this.voices = this.voices.filter((x) => x !== v);
        }, (sampleDrop + 0.12) * 1000);
      });
    }

    // 2. Ignition cut relay click
    const clickSrc = this.ctx.createBufferSource();
    clickSrc.buffer = this.noiseBuf;
    const clickBp = this.ctx.createBiquadFilter();
    clickBp.type = 'bandpass';
    clickBp.frequency.value = 1850;
    clickBp.Q.value = 4.2;
    const clickGain = this.ctx.createGain();
    clickGain.gain.setValueAtTime(0.0001, now);
    clickGain.gain.linearRampToValueAtTime(0.085, now + 0.003);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.020);
    clickSrc.connect(clickBp).connect(clickGain).connect(this.masterGain);
    clickSrc.start(now, 0.2, 0.026);

    // 3. Final decelerating compression shudders as the crank halts
    const shudders = isV8
      ? [
          { off: 0.12, f0: 66, f1: 25, amp: 0.36, dur: 0.12, airHz: 185 },
          { off: 0.26, f0: 52, f1: 21, amp: 0.30, dur: 0.14, airHz: 145 },
          { off: 0.43, f0: 40, f1: 18, amp: 0.24, dur: 0.16, airHz: 110 }
        ]
      : isV12
        ? [
            { off: 0.10, f0: 82, f1: 34, amp: 0.28, dur: 0.095, airHz: 250 },
            { off: 0.22, f0: 58, f1: 24, amp: 0.20, dur: 0.12, airHz: 180 }
          ]
        : [
            { off: 0.11, f0: 70, f1: 28, amp: 0.28, dur: 0.105, airHz: 210 },
            { off: 0.25, f0: 48, f1: 22, amp: 0.21, dur: 0.13, airHz: 155 }
          ];

    shudders.forEach((s) => {
      const t = now + s.off;
      const thud = this.ctx.createOscillator();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(s.f0, t);
      thud.frequency.exponentialRampToValueAtTime(s.f1, t + s.dur);
      const thudGain = this.ctx.createGain();
      thudGain.gain.setValueAtTime(0.0001, t);
      thudGain.gain.linearRampToValueAtTime(s.amp, t + 0.012);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, t + s.dur + 0.015);
      thud.connect(thudGain).connect(this.masterGain);
      thud.start(t);
      thud.stop(t + s.dur + 0.025);

      const chuff = this.ctx.createBufferSource();
      chuff.buffer = this.noiseBuf;
      const chuffBp = this.ctx.createBiquadFilter();
      chuffBp.type = 'bandpass';
      chuffBp.frequency.value = s.airHz;
      chuffBp.Q.value = 1.6;
      const chuffGain = this.ctx.createGain();
      chuffGain.gain.setValueAtTime(0.0001, t);
      chuffGain.gain.linearRampToValueAtTime(s.amp * 0.42, t + 0.015);
      chuffGain.gain.exponentialRampToValueAtTime(0.0001, t + s.dur);
      chuff.connect(chuffBp).connect(chuffGain).connect(this.masterGain);
      chuff.start(t, Math.random() * 1.1, s.dur + 0.02);
    });

    // 4. Intake plenum / throttle-body pressure sigh
    const sighT = now + 0.15;
    const sighSrc = this.ctx.createBufferSource();
    sighSrc.buffer = this.noiseBuf;
    const sighBp = this.ctx.createBiquadFilter();
    sighBp.type = 'bandpass';
    sighBp.frequency.setValueAtTime(isV8 ? 540 : 720, sighT);
    sighBp.frequency.exponentialRampToValueAtTime(175, sighT + 0.42);
    sighBp.Q.value = 1.8;
    const sighGain = this.ctx.createGain();
    sighGain.gain.setValueAtTime(0.0001, sighT);
    sighGain.gain.linearRampToValueAtTime(isV8 ? 0.15 : 0.13, sighT + 0.06);
    sighGain.gain.exponentialRampToValueAtTime(0.0001, sighT + 0.45);
    sighSrc.connect(sighBp).connect(sighGain).connect(this.masterGain);
    sighSrc.start(sighT, 0.35, 0.48);

    // 5. Turbocharger shaft coast-down whistle (Pagani V12 BiTurbo & W206 2.0T only)
    if (hasTurbo) {
      const tStart = now + 0.03;
      const tDur = isV12 ? 0.72 : 0.58;
      const tAir = this.ctx.createBufferSource();
      tAir.buffer = this.noiseBuf;
      tAir.loop = true;
      const tBp = this.ctx.createBiquadFilter();
      tBp.type = 'bandpass';
      tBp.frequency.setValueAtTime(isV12 ? 2750 : 2100, tStart);
      tBp.frequency.exponentialRampToValueAtTime(520, tStart + tDur);
      tBp.Q.value = 6.5;
      const tGain = this.ctx.createGain();
      tGain.gain.setValueAtTime(0.0001, tStart);
      tGain.gain.linearRampToValueAtTime(isV12 ? 0.095 : 0.065, tStart + 0.05);
      tGain.gain.exponentialRampToValueAtTime(0.0001, tStart + tDur);
      tAir.connect(tBp).connect(tGain).connect(this.masterGain);
      tAir.start(tStart);
      tAir.stop(tStart + tDur + 0.04);
    }

    // 6. Subtle hot-exhaust cool-down metallic ticks (auto-cancelled if engine restarts)
    [950, 1780].forEach((delayMs, idx) => {
      window.setTimeout(() => {
        if (mySession !== this.sessionId || this.engineRunning || !this.enabled || !this.ctx) return;
        const t = this.ctx.currentTime;
        const ping = this.ctx.createOscillator();
        ping.type = 'triangle';
        ping.frequency.value = (isV12 ? 4300 : 3400) + idx * 520 + Math.random() * 280;
        const pingGain = this.ctx.createGain();
        pingGain.gain.setValueAtTime(0.0001, t);
        pingGain.gain.linearRampToValueAtTime(0.022, t + 0.002);
        pingGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
        ping.connect(pingGain).connect(this.masterGain);
        ping.start(t);
        ping.stop(t + 0.028);
      }, delayMs);
    });
  }

  triggerV8Overrun(level) {
    if (!this.ctx || !this.noiseBuf || !this.enabled) return;
    const now = this.ctx.currentTime;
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
      const effRpm = 720 + effNorm * 6380;
      const fireHz = effRpm / 15;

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

      rig.crossOsc.frequency.setTargetAtTime(Math.max(24, fireHz * 0.75), now, 0.03);
      rig.crossLp.frequency.setTargetAtTime(240 + effNorm * 950, now, 0.04);
      rig.crossGain.gain.setTargetAtTime(0.44 - effNorm * 0.24, now, 0.05);

      rig.bankLOsc.frequency.setTargetAtTime(fireHz, now, 0.028);
      rig.bankROsc.frequency.setTargetAtTime(fireHz * 1.0078, now, 0.028);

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
      if (elapsed < 0.37) {
        flareNorm = 0.0;
      } else if (elapsed < 0.54) {
        flareNorm = ((elapsed - 0.37) / 0.17) * 0.38;
      } else {
        const decay = Math.max(0, 1 - (elapsed - 0.54) / 1.04);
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

    const howlCurve = Math.pow(Math.max(0, (effNorm - 0.15) / 0.85), 1.38);
    rig.howlOsc.frequency.setTargetAtTime(fireHz * 1.997, now, 0.028);
    rig.howlBp.frequency.setTargetAtTime(560 + effNorm * 2450, now, 0.04);
    rig.howlGain.gain.setTargetAtTime(0.03 + howlCurve * 0.55, now, 0.04);

    rig.raspBp.frequency.setTargetAtTime(220 + effNorm * 1250, now, 0.04);
    rig.raspGain.gain.setTargetAtTime(0.15 + effNorm * 0.26, now, 0.05);
    rig.preDriveGain.gain.setTargetAtTime(0.64 + effNorm * 1.04, now, 0.045);
    rig.titaniumPeak.gain.setTargetAtTime(4.0 + effNorm * 6.5, now, 0.05);

    rig.turboAirBp.frequency.setTargetAtTime(2400 + this.synthBoost * 3400, now, 0.05);
    rig.turboAirGain.gain.setTargetAtTime(0.0001 + Math.pow(this.synthBoost, 1.25) * 0.14, now, 0.06);
    rig.turboOsc.frequency.setTargetAtTime(1950 + this.synthBoost * 2450, now, 0.05);
    rig.turboOscGain.gain.setTargetAtTime(0.0001 + Math.pow(this.synthBoost, 1.6) * 0.020, now, 0.06);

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
    const wasRunning = this.engineRunning && this.enabled && Boolean(this.ctx);
    this.engineRunning = false;
    this.sessionId++;
    if (wasRunning) {
      this.playShutdown(this.sessionId);
    } else {
      this.stopVoices(0.35);
    }
  }
}
