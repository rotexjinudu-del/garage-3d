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
    start: '/start.mp3',
    loop: '/loop.mp3',
    idleRate: 1.12,
    revSpan: 1.68,
    idleFreq: 2400,
    revFreqSpan: 7200,
    gainScale: 1.15
  }
};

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

    this.currentRate = this.profile.idleRate;
    this.lastTickCtxTime = 0;
  }

  async loadBank(carId) {
    const id = AUDIO_PROFILES[carId] ? carId : 'panamera';
    if (this.banks.has(id)) return this.banks.get(id);
    if (this.bankPromises.has(id)) return this.bankPromises.get(id);

    const cfg = AUDIO_PROFILES[id];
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
    this.startBuf = bank.startBuf;
    this.loopBuf = bank.loopBuf;
    this.startBounds = bank.startBounds;
    this.loopBounds = bank.loopBounds;
  }

  async setCar(carId) {
    const nextId = AUDIO_PROFILES[carId] ? carId : 'panamera';
    if (nextId === this.activeCarId && this.loopBuf) return;

    this.activeCarId = nextId;
    this.profile = AUDIO_PROFILES[nextId];
    this.currentRate = this.profile.idleRate;
    const myToken = ++this.bankToken;

    this.stopVoices(0.14);
    this.startBuf = null;
    this.loopBuf = null;

    if (!this.ctx) return;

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

    if (!this.loopBuf) {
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

    if (this.engineRunning && !this.primaryVoice && !this.startVoice && this.loopBuf) {
      this.startSeamlessLoop(0.35);
    }
  }

  disable() {
    this.enabled = false;
    this.stopVoices(0.25);
  }

  ensureWatchdog() {
    if (this.watchdogId) return;
    this.watchdogId = window.setInterval(() => {
      if (this.enabled && this.engineRunning && this.primaryVoice) {
        this.checkCrossfade();
      }
    }, 45);
  }

  playIgnition() {
    this.engineRunning = true;
    this.sessionId++;
    const mySession = this.sessionId;
    this.stopVoices(0.12);

    if (!this.enabled || !this.ctx) return;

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
