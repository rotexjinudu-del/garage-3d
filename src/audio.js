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

  // Trim baked-in MP3 edge fades/clicks if clip has enough length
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
  constructor() {
    this.ctx = null;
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

    this.currentRate = 0.85;
    this.lastTickCtxTime = 0;
  }

  async enable() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 3200;
      this.filter.Q.value = 0.7;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.36;

      this.filter.connect(this.masterGain).connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    if (!this.loopBuf && !this.loading) {
      this.loading = true;
      try {
        const [sRes, lRes] = await Promise.all([fetch('/start.mp3'), fetch('/loop.mp3')]);
        const [sArr, lArr] = await Promise.all([sRes.arrayBuffer(), lRes.arrayBuffer()]);
        const [sBuf, lBuf] = await Promise.all([
          this.ctx.decodeAudioData(sArr),
          this.ctx.decodeAudioData(lArr)
        ]);
        this.startBuf = sBuf;
        this.loopBuf = lBuf;
        this.startBounds = findActiveBounds(sBuf, 0.008, false);
        this.loopBounds = findActiveBounds(lBuf, 0.008, true);
      } finally {
        this.loading = false;
      }
    }

    this.enabled = true;
    this.ensureWatchdog();

    if (this.engineRunning && !this.primaryVoice && !this.startVoice) {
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

    if (!this.enabled || !this.ctx || !this.startBuf || !this.loopBuf) return;

    this.igniting = true;
    const now = this.ctx.currentTime;
    const { start, end } = this.startBounds;
    const activeDur = Math.max(0.25, end - start);
    const blendDur = Math.min(0.6, activeDur * 0.34);

    // Open filter brightly for the raw starter/ignition bark
    this.filter.frequency.cancelScheduledValues(now);
    this.filter.frequency.setTargetAtTime(6500, now, 0.04);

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

      // Crossfade ignition tail seamlessly into dual-voice loop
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
    // Fallback hardware loop prevents silence if browser pauses timers in background tab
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

    // Advance buffer cursor in actual sample-playback seconds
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
    this.currentRate = 0.84 + norm * 1.38;

    const now = this.ctx.currentTime;
    this.voices.forEach((v) => {
      v.src.playbackRate.setTargetAtTime(this.currentRate, now, 0.045);
    });

    const targetGain = 0.30 + norm * 0.34;
    this.masterGain.gain.setTargetAtTime(targetGain, now, 0.06);

    if (!this.igniting) {
      // Smooth tone opening: warm V8 rumble at idle -> crisp roar at redline
      const targetFreq = 1900 + norm * 5800;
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
