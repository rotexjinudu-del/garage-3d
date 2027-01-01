function buildFadeCurve(fadeIn, steps = 32) {
  const curve = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    // Equal-power sin/cos crossfade avoids volume dips in the middle of the blend
    curve[i] = fadeIn ? Math.sin(t * Math.PI * 0.5) : Math.cos(t * Math.PI * 0.5);
  }
  return curve;
}

const FADE_IN_CURVE = buildFadeCurve(true);
const FADE_OUT_CURVE = buildFadeCurve(false);

const AUDIO_PROFILES = {
  panamera: {
    start: '/start.mp3',
    loop: '/loop.mp3',
    idleRate: 0.84,
    revSpan: 1.38,
    idleFreq: 1900,
    revFreqSpan: 5800,
    gainScale: 1.0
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
    idleFreq: 2400,
    revFreqSpan: 8200,
    gainScale: 1.35
  }
};

function makeDistortionCurve(amount = 18) {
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
    1.0,   // 6th-order primary V12 firing note
    0.72,  // 12th-order harmonic
    0.52,  // 18th-order titanium ring
    0.34,
    0.22,
    0.17,
    0.11,
    0.08,
    0.05,
    0.038,
    0.025,
    0.018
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

    // V12 BiTurbo synthesizer state
    this.v12Wave = null;
    this.noiseBuf = null;
    this.distCurve = makeDistortionCurve(20);
    this.synthRig = null;
    this.synthIgnitionStart = 0;
    this.synthIgnitionUntil = 0;
    this.synthBoost = 0;
    this.lastSynthNorm = 0;
    this.lastSynthTime = 0;
    this.lastBovTime = 0;

    this.currentRate = this.profile.idleRate;
    this.lastTickCtxTime = 0;
  }

  isSynthProfile(profile = this.profile) {
    return Boolean(profile && profile.synth);
  }

  ensureSynthAssets() {
    if (!this.ctx) return;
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

  // ---------- Real-Time 6.0L V12 BiTurbo Synthesizer (Pagani) ----------
  playStarterCrank(now) {
    if (!this.ctx) return;
    const crankOsc = this.ctx.createOscillator();
    crankOsc.type = 'sawtooth';
    crankOsc.frequency.setValueAtTime(128, now);
    crankOsc.frequency.linearRampToValueAtTime(168, now + 0.34);

    // Rapid compression cadence (12 cylinders cranking)
    const pulseLfo = this.ctx.createOscillator();
    pulseLfo.type = 'sine';
    pulseLfo.frequency.value = 15;
    const pulseDepth = this.ctx.createGain();
    pulseDepth.gain.value = 0.22;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 540;
    bp.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.42, now + 0.04);
    gain.gain.setValueAtTime(0.42, now + 0.28);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.39);

    pulseLfo.connect(pulseDepth).connect(gain.gain);
    crankOsc.connect(bp).connect(gain).connect(this.masterGain);

    crankOsc.start(now);
    pulseLfo.start(now);
    crankOsc.stop(now + 0.42);
    pulseLfo.stop(now + 0.42);
  }

  startSynthRig(withIgnition = false) {
    if (!this.ctx || !this.enabled) return;
    this.ensureSynthAssets();
    this.stopSynthRig(0.08);

    const now = this.ctx.currentTime;
    const rigGain = this.ctx.createGain();
    rigGain.gain.setValueAtTime(0.0001, now);

    if (withIgnition) {
      this.playStarterCrank(now);
      this.synthIgnitionStart = now;
      this.synthIgnitionUntil = now + 1.38;
      // Engine catches right at 0.30s with a loud cold-start V12 bark
      rigGain.gain.setValueAtTime(0.0001, now + 0.26);
      rigGain.gain.linearRampToValueAtTime(1.18, now + 0.39);
      rigGain.gain.linearRampToValueAtTime(0.95, now + 0.95);
    } else {
      this.synthIgnitionUntil = 0;
      rigGain.gain.linearRampToValueAtTime(0.95, now + 0.28);
    }

    const preDriveGain = this.ctx.createGain();
    preDriveGain.gain.value = 0.72;

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.distCurve;
    shaper.oversample = '2x';

    // Dual titanium exhaust body formants
    const bodyPeak = this.ctx.createBiquadFilter();
    bodyPeak.type = 'peaking';
    bodyPeak.frequency.value = 410;
    bodyPeak.Q.value = 1.3;
    bodyPeak.gain.value = 5.5;

    const titaniumPeak = this.ctx.createBiquadFilter();
    titaniumPeak.type = 'peaking';
    titaniumPeak.frequency.value = 1360;
    titaniumPeak.Q.value = 2.0;
    titaniumPeak.gain.value = 6.5;

    // 3rd-order displacement sub-rumble
    const subOsc = this.ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.value = 49;
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.50;

    // Dual slightly detuned V12 banks (6th-order firing note)
    const bankLOsc = this.ctx.createOscillator();
    bankLOsc.setPeriodicWave(this.v12Wave);
    bankLOsc.frequency.value = 98;
    const bankLGain = this.ctx.createGain();
    bankLGain.gain.value = 0.56;

    const bankROsc = this.ctx.createOscillator();
    bankROsc.setPeriodicWave(this.v12Wave);
    bankROsc.frequency.value = 98.65;
    const bankRGain = this.ctx.createGain();
    bankRGain.gain.value = 0.54;

    // High-RPM 12th-order F1/Pagani titanium scream layer
    const howlOsc = this.ctx.createOscillator();
    howlOsc.type = 'sawtooth';
    howlOsc.frequency.value = 196;
    const howlBp = this.ctx.createBiquadFilter();
    howlBp.type = 'bandpass';
    howlBp.frequency.value = 520;
    howlBp.Q.value = 1.9;
    const howlGain = this.ctx.createGain();
    howlGain.gain.value = 0.05;

    // Organic combustion micro-jitter so banks breathe instead of sounding static
    const jitterLfo = this.ctx.createOscillator();
    jitterLfo.type = 'sine';
    jitterLfo.frequency.value = 23;
    const jitterL = this.ctx.createGain();
    jitterL.gain.value = 13;
    const jitterR = this.ctx.createGain();
    jitterR.gain.value = -17;

    // Exhaust gas rasp noise
    const raspSrc = this.ctx.createBufferSource();
    raspSrc.buffer = this.noiseBuf;
    raspSrc.loop = true;
    const raspBp = this.ctx.createBiquadFilter();
    raspBp.type = 'bandpass';
    raspBp.frequency.value = 280;
    raspBp.Q.value = 1.5;
    const raspGain = this.ctx.createGain();
    raspGain.gain.value = 0.14;

    // Twin-Turbo spool whistle (clean metallic path bypassing shaper)
    const turboOsc = this.ctx.createOscillator();
    turboOsc.type = 'sine';
    turboOsc.frequency.value = 2400;
    const turboOscGain = this.ctx.createGain();
    turboOscGain.gain.value = 0.0001;

    const turboAirSrc = this.ctx.createBufferSource();
    turboAirSrc.buffer = this.noiseBuf;
    turboAirSrc.loop = true;
    const turboAirBp = this.ctx.createBiquadFilter();
    turboAirBp.type = 'bandpass';
    turboAirBp.frequency.value = 3000;
    turboAirBp.Q.value = 5.2;
    const turboAirGain = this.ctx.createGain();
    turboAirGain.gain.value = 0.0001;

    // Wire engine voice graph
    subOsc.connect(subGain).connect(preDriveGain);
    bankLOsc.connect(bankLGain).connect(preDriveGain);
    bankROsc.connect(bankRGain).connect(preDriveGain);
    howlOsc.connect(howlBp).connect(howlGain).connect(preDriveGain);
    raspSrc.connect(raspBp).connect(raspGain).connect(preDriveGain);

    jitterLfo.connect(jitterL).connect(bankLOsc.detune);
    jitterLfo.connect(jitterR).connect(bankROsc.detune);

    preDriveGain.connect(shaper).connect(bodyPeak).connect(titaniumPeak).connect(rigGain);
    turboOsc.connect(turboOscGain).connect(rigGain);
    turboAirSrc.connect(turboAirBp).connect(turboAirGain).connect(rigGain);
    rigGain.connect(this.filter);

    const sources = [subOsc, bankLOsc, bankROsc, howlOsc, jitterLfo, raspSrc, turboOsc, turboAirSrc];
    sources.forEach((s) => s.start(now));

    this.synthBoost = 0;
    this.lastSynthNorm = 0;
    this.lastSynthTime = now;
    this.synthRig = {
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
      raspBp,
      raspGain,
      turboOsc,
      turboOscGain,
      turboAirBp,
      turboAirGain,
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

  triggerBovAndPops(boostLevel) {
    if (!this.ctx || !this.noiseBuf || !this.enabled) return;
    const now = this.ctx.currentTime;

    // 1. Pagani Huayra twin-turbo wastegate flutter ("psshh-tu-tu-tu")
    const bovSrc = this.ctx.createBufferSource();
    bovSrc.buffer = this.noiseBuf;
    bovSrc.loop = true;

    const bovBp = this.ctx.createBiquadFilter();
    bovBp.type = 'bandpass';
    bovBp.frequency.setValueAtTime(4800, now);
    bovBp.frequency.exponentialRampToValueAtTime(1650, now + 0.42);
    bovBp.Q.value = 3.2;

    const bovGain = this.ctx.createGain();
    const peak = Math.min(0.28, 0.12 + boostLevel * 0.18);
    bovGain.gain.setValueAtTime(0.0001, now);
    bovGain.gain.linearRampToValueAtTime(peak, now + 0.03);
    // Subtle 3-pulse flutter envelope
    bovGain.gain.linearRampToValueAtTime(peak * 0.35, now + 0.11);
    bovGain.gain.linearRampToValueAtTime(peak * 0.78, now + 0.17);
    bovGain.gain.linearRampToValueAtTime(peak * 0.25, now + 0.25);
    bovGain.gain.linearRampToValueAtTime(peak * 0.52, now + 0.31);
    bovGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

    bovSrc.connect(bovBp).connect(bovGain).connect(this.masterGain);
    bovSrc.start(now);
    bovSrc.stop(now + 0.48);

    // 2. Titanium exhaust overrun crackle pops
    const popCount = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < popCount; i++) {
      const t = now + 0.07 + i * (0.065 + Math.random() * 0.06);
      const popSrc = this.ctx.createBufferSource();
      popSrc.buffer = this.noiseBuf;
      const popBp = this.ctx.createBiquadFilter();
      popBp.type = 'bandpass';
      popBp.frequency.value = 180 + Math.random() * 260;
      popBp.Q.value = 1.6;
      const popGain = this.ctx.createGain();
      const popAmp = (0.20 + Math.random() * 0.16) * Math.min(1, boostLevel + 0.25);
      popGain.gain.setValueAtTime(0.0001, t);
      popGain.gain.linearRampToValueAtTime(popAmp, t + 0.008);
      popGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);

      popSrc.connect(popBp).connect(popGain).connect(this.masterGain);
      popSrc.start(t, Math.random() * 1.2, 0.09);
    }
  }

  updateSynth(rpm) {
    if (!this.ctx) return;
    if (!this.synthRig) this.startSynthRig(false);
    const rig = this.synthRig;
    if (!rig) return;

    const now = this.ctx.currentTime;
    const dt = Math.min(0.1, Math.max(0.004, now - (this.lastSynthTime || now)));
    this.lastSynthTime = now;

    const liveNorm = Math.min(1, Math.max(0, (rpm - 1800) / 6400));

    // Cold-start RPM bark envelope during the first 1.38s
    let flareNorm = 0;
    if (now < this.synthIgnitionUntil) {
      const elapsed = now - this.synthIgnitionStart;
      if (elapsed < 0.28) {
        flareNorm = 0.02;
      } else if (elapsed < 0.48) {
        flareNorm = ((elapsed - 0.28) / 0.20) * 0.44;
      } else {
        const decay = Math.max(0, 1 - (elapsed - 0.48) / 0.90);
        flareNorm = decay * decay * 0.44;
      }
    }

    const effNorm = Math.max(liveNorm, flareNorm);
    // Map normalized telemetry to acoustic V12 RPM: 980 idle -> 7,800 redline scream
    const effRpm = 980 + effNorm * 6820;
    const fireHz = effRpm / 10; // 6 pulses per rev (98 Hz -> 780 Hz)

    // Smooth twin-turbo boost spool with realistic lag
    const boostTarget = Math.max(0, (liveNorm - 0.14) / 0.86);
    const boostRate = boostTarget > this.synthBoost ? 3.2 : 2.1;
    this.synthBoost += (boostTarget - this.synthBoost) * Math.min(1, dt * boostRate);

    // Detect sharp throttle lift from high boost -> wastegate flutter & exhaust pops
    if (
      liveNorm < this.lastSynthNorm - 0.022 &&
      this.synthBoost > 0.32 &&
      now > this.lastBovTime + 0.72
    ) {
      this.lastBovTime = now;
      this.triggerBovAndPops(this.synthBoost);
    }
    this.lastSynthNorm = liveNorm;

    rig.subOsc.frequency.setTargetAtTime(Math.max(20, fireHz * 0.5), now, 0.03);
    rig.subGain.gain.setTargetAtTime(0.50 - effNorm * 0.20, now, 0.05);

    rig.bankLOsc.frequency.setTargetAtTime(fireHz, now, 0.028);
    rig.bankROsc.frequency.setTargetAtTime(fireHz * 1.0068, now, 0.028);

    // Titanium 12th-order howl kicks in hard past 35% RPM
    const howlCurve = Math.pow(Math.max(0, (effNorm - 0.12) / 0.88), 1.35);
    rig.howlOsc.frequency.setTargetAtTime(fireHz * 1.996, now, 0.028);
    rig.howlBp.frequency.setTargetAtTime(520 + effNorm * 2600, now, 0.04);
    rig.howlGain.gain.setTargetAtTime(0.05 + howlCurve * 0.58, now, 0.04);

    // Exhaust gas rasp & overdrive saturation scale with load
    rig.raspBp.frequency.setTargetAtTime(260 + effNorm * 1350, now, 0.04);
    rig.raspGain.gain.setTargetAtTime(0.12 + effNorm * 0.28, now, 0.05);
    rig.preDriveGain.gain.setTargetAtTime(0.68 + effNorm * 1.08, now, 0.045);
    rig.titaniumPeak.gain.setTargetAtTime(5.5 + effNorm * 6.5, now, 0.05);

    // Twin-turbo spool whistle
    rig.turboOsc.frequency.setTargetAtTime(2350 + this.synthBoost * 4350, now, 0.05);
    rig.turboOscGain.gain.setTargetAtTime(0.0001 + Math.pow(this.synthBoost, 1.4) * 0.085, now, 0.06);
    rig.turboAirBp.frequency.setTargetAtTime(2900 + this.synthBoost * 4400, now, 0.05);
    rig.turboAirGain.gain.setTargetAtTime(0.0001 + Math.pow(this.synthBoost, 1.2) * 0.13, now, 0.06);

    const targetGain = (0.28 + effNorm * 0.34) * this.profile.gainScale;
    this.masterGain.gain.setTargetAtTime(targetGain, now, 0.05);

    const targetFreq = this.profile.idleFreq + effNorm * this.profile.revFreqSpan;
    this.filter.frequency.setTargetAtTime(targetFreq, now, 0.05);
  }

  // ---------- Sample-Based Ignition & Loop Engine (Panamera / W206) ----------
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
