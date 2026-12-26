export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.volume = 0.7;
    this.muted = false;
    this.lastImpactAt = 0;
    this.icqBuffer = null;
    this.icqLoading = false;
    this.icqFallbackAudio = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    this.ensureIcqLoaded();
  }

  ensureIcqLoaded() {
    if (this.icqBuffer || this.icqLoading) return;
    this.icqLoading = true;
    fetch("/sounds/icq_error.mp3")
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("no icq"))))
      .then((buf) => (this.ctx ? this.ctx.decodeAudioData(buf) : null))
      .then((decoded) => {
        if (decoded) this.icqBuffer = decoded;
      })
      .catch(() => {
        this.icqLoading = false;
      });
    if (!this.icqFallbackAudio) {
      const a = new Audio("/sounds/icq_error.mp3");
      a.preload = "auto";
      this.icqFallbackAudio = a;
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
  }

  gain(mult = 1) {
    if (this.muted || !this.ctx) return null;
    const g = this.ctx.createGain();
    g.gain.value = this.volume * mult;
    g.connect(this.ctx.destination);
    return g;
  }

  tone(freq, dur, type = "sine", vol = 0.25, delay = 0, freqEnd = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol * this.volume, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, filterFreq = 1200, filterType = "bandpass", vol = 0.25, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp((-i / len) * 2.8);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.Q.value = 1.4;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol * this.volume, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(t0);
  }

  beepCell() {
    this.unlock();
    this.tone(2450, 0.09, "square", 0.14);
  }

  beepOk() {
    this.unlock();
    this.tone(2200, 0.08, "square", 0.13, 0);
    this.tone(2950, 0.12, "square", 0.15, 0.09);
  }

  beepBad() {
    this.unlock();
    if (this.muted) return;
    if (this.ctx && this.icqBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.icqBuffer;
      const g = this.ctx.createGain();
      g.gain.value = Math.min(1.0, this.volume * 1.1);
      src.connect(g);
      g.connect(this.ctx.destination);
      src.start();
      return;
    }
    if (this.icqFallbackAudio) {
      try {
        this.icqFallbackAudio.currentTime = 0;
        this.icqFallbackAudio.volume = Math.min(1, this.volume);
        this.icqFallbackAudio.play().catch(() => {});
        return;
      } catch {}
    }
    // Synth fallback if audio file missing
    this.tone(220, 0.18, "sawtooth", 0.22, 0, 165);
    this.tone(185, 0.22, "sawtooth", 0.22, 0.14, 140);
  }

  crateSlide() {
    this.unlock();
    this.noise(0.18, 680, "bandpass", 0.18);
    this.tone(140, 0.14, "triangle", 0.06, 0, 210);
  }

  supervisorCall() {
    this.unlock();
    this.tone(660, 0.14, "sine", 0.18, 0);
    this.tone(520, 0.18, "sine", 0.18, 0.15);
    this.tone(660, 0.22, "sine", 0.18, 0.34);
  }

  gbrYell() {
    this.unlock();
    // Sharp security whistle chirp + stern low alert
    this.tone(2450, 0.12, "triangle", 0.18, 0, 2900);
    this.tone(2850, 0.16, "triangle", 0.18, 0.11, 2100);
    this.tone(180, 0.22, "sawtooth", 0.16, 0.26, 125);
  }

  cameraAlarm() {
    this.unlock();
    this.tone(1680, 0.14, "square", 0.14, 0);
    this.tone(1120, 0.14, "square", 0.14, 0.14);
    this.tone(1680, 0.18, "square", 0.14, 0.28);
  }

  gunshot() {
    this.unlock();
    this.noise(0.24, 900, "lowpass", 0.45);
    this.noise(0.12, 2600, "highpass", 0.28);
    this.tone(140, 0.15, "sawtooth", 0.25, 0, 38);
  }

  tapeRip() {
    this.unlock();
    this.noise(0.20, 2400, "bandpass", 0.24);
    this.tone(420, 0.08, "triangle", 0.08, 0.05, 620);
  }

  potionDrink() {
    this.unlock();
    this.tone(360, 0.10, "sine", 0.18, 0, 580);
    this.tone(480, 0.10, "sine", 0.18, 0.10, 760);
    this.tone(620, 0.16, "triangle", 0.16, 0.20, 980);
  }

  policeSiren() {
    this.unlock();
    for (let i = 0; i < 4; i++) {
      this.tone(680, 0.26, "sawtooth", 0.13, i * 0.52, 920);
      this.tone(920, 0.26, "sawtooth", 0.13, i * 0.52 + 0.26, 680);
    }
  }

  beepClick() {
    this.unlock();
    this.tone(1100, 0.035, "triangle", 0.09);
  }

  itemGrab() {
    this.unlock();
    this.noise(0.06, 900, "bandpass", 0.12);
    this.tone(360, 0.05, "triangle", 0.06, 0, 480);
  }

  itemThrow() {
    this.unlock();
    this.noise(0.11, 520, "lowpass", 0.16);
    this.tone(190, 0.08, "sine", 0.08, 0, 95);
  }

  itemInCrate() {
    this.unlock();
    this.tone(523, 0.08, "triangle", 0.18, 0);
    this.tone(659, 0.1, "triangle", 0.18, 0.06);
    this.tone(784, 0.14, "triangle", 0.2, 0.12);
  }

  impact(intensity = 0.5, fragile = false) {
    const now = performance.now();
    if (now - this.lastImpactAt < 65) return;
    this.lastImpactAt = now;
    const clamped = Math.max(0.1, Math.min(1, intensity));
    if (fragile && clamped > 0.35) {
      // Crisp crackle
      this.noise(0.12, 3200, "highpass", 0.14 * clamped);
      this.tone(1600, 0.06, "triangle", 0.08 * clamped, 0, 820);
    } else {
      this.noise(0.09, 450, "lowpass", 0.22 * clamped);
      this.tone(120, 0.07, "sine", 0.12 * clamped, 0, 58);
    }
  }

  crunchBreak(isGlass = false) {
    this.unlock();
    if (isGlass) {
      this.noise(0.28, 3800, "highpass", 0.36);
      this.noise(0.18, 2200, "bandpass", 0.28, 0.05);
      for (let i = 0; i < 4; i++) {
        this.tone(1800 + Math.random() * 2400, 0.09, "triangle", 0.12, 0.03 + i * 0.04, 650);
      }
    } else {
      // Cardboard crunch + snap
      this.noise(0.24, 950, "bandpass", 0.35);
      this.noise(0.16, 2100, "highpass", 0.2, 0.04);
      this.tone(130, 0.16, "sawtooth", 0.18, 0, 48);
    }
  }

  fineAlert() {
    this.unlock();
    this.tone(440, 0.16, "sawtooth", 0.16, 0.18, 300);
    this.tone(310, 0.24, "sawtooth", 0.18, 0.34, 190);
    this.tone(210, 0.32, "square", 0.14, 0.56, 155);
  }

  cashPayout() {
    this.unlock();
    const notes = [587.3, 783.9, 987.7, 1174.6];
    notes.forEach((f, idx) => this.tone(f, 0.16, "triangle", 0.18, idx * 0.065));
  }

  gofraDump() {
    this.unlock();
    this.noise(0.22, 620, "lowpass", 0.24, 0);
    this.noise(0.18, 780, "bandpass", 0.2, 0.12);
    this.tone(140, 0.14, "sine", 0.14, 0.02, 70);
    this.tone(110, 0.12, "sine", 0.12, 0.15, 55);
  }

  liftStart() {
    this.unlock();
    this.tone(130, 0.45, "sine", 0.09, 0, 175);
  }

  liftDing() {
    this.unlock();
    this.tone(1046, 0.38, "sine", 0.16, 0);
    this.tone(1318, 0.48, "sine", 0.14, 0.18);
  }

  step(isMetal = true) {
    if (!this.ctx || this.muted) return;
    if (isMetal) {
      this.noise(0.045, 1650, "bandpass", 0.045);
      this.tone(220 + Math.random() * 60, 0.035, "triangle", 0.02, 0, 120);
    } else {
      this.noise(0.05, 520, "lowpass", 0.055);
    }
  }
}
