/**
 * Procedural WebAudio SFX & BGM Engine (Trailer Music, Ambient Lab BGM, and Game SFX).
 * Unlocks automatically on the first user gesture and persists SFX/BGM mute preferences in localStorage.
 */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmMuted = false;
    this._activeTrack = null; // 'trailer' | 'lab' | null
    this._queuedTrack = null;
    this._bgmTimer = null;
    this._bgmStep = 0;
    this._bgmGain = null;
    this._unlockBound = false;

    try {
      this.muted = localStorage.getItem('chemlab_muted') === '1';
      this.bgmMuted = localStorage.getItem('chemlab_bgm_muted') === '1';
    } catch {
      this.muted = false;
      this.bgmMuted = false;
    }
    this._bindGestureUnlock();
  }

  _bindGestureUnlock() {
    if (this._unlockBound || typeof window === 'undefined') return;
    this._unlockBound = true;
    const unlock = () => {
      const ctx = this._ensureCtx(true);
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().then(() => {
          if (this._queuedTrack && !this.bgmMuted) {
            const tr = this._queuedTrack;
            this._queuedTrack = null;
            if (tr === 'trailer') this.startTrailerMusic();
            else if (tr === 'lab') this.startLabBgm();
          }
        }).catch(() => {});
      } else if (ctx && this._queuedTrack && !this.bgmMuted) {
        const tr = this._queuedTrack;
        this._queuedTrack = null;
        if (tr === 'trailer') this.startTrailerMusic();
        else if (tr === 'lab') this.startLabBgm();
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  _ensureCtx(force = false) {
    if (!force && this.muted && this.bgmMuted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  isMuted() {
    return this.muted;
  }

  isBgmMuted() {
    return this.bgmMuted;
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem('chemlab_muted', this.muted ? '1' : '0');
    } catch {}
    if (!this.muted) this.playPop();
    return this.muted;
  }

  toggleBgmMute() {
    this.bgmMuted = !this.bgmMuted;
    try {
      localStorage.setItem('chemlab_bgm_muted', this.bgmMuted ? '1' : '0');
    } catch {}
    if (this.bgmMuted) {
      const prev = this._activeTrack || this._queuedTrack;
      this._stopBgmLoop();
      this._queuedTrack = prev;
    } else {
      const tr = this._queuedTrack || this._activeTrack || 'lab';
      if (tr === 'trailer') this.startTrailerMusic();
      else this.startLabBgm();
    }
    return this.bgmMuted;
  }

  _tone(freq, dur = 0.1, type = 'sine', gainVal = 0.11, delay = 0, slideTo = null, dest = null) {
    if (!dest && this.muted) return;
    const ctx = this._ensureCtx(Boolean(dest));
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainVal), now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(dest || ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  _ensureBgmBus() {
    const ctx = this._ensureCtx(true);
    if (!ctx) return null;
    if (!this._bgmGain) {
      this._bgmGain = ctx.createGain();
      this._bgmGain.gain.value = 0.9;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2100;
      this._bgmGain.connect(filter);
      filter.connect(ctx.destination);
    }
    return { ctx, bus: this._bgmGain };
  }

  _stopBgmLoop() {
    if (this._bgmTimer) {
      clearInterval(this._bgmTimer);
      this._bgmTimer = null;
    }
    this._activeTrack = null;
  }

  startTrailerMusic() {
    this._queuedTrack = 'trailer';
    if (this.bgmMuted) return;
    const setup = this._ensureBgmBus();
    if (!setup || setup.ctx.state === 'suspended') return;
    if (this._activeTrack === 'trailer' && this._bgmTimer) return;
    this._stopBgmLoop();
    this._activeTrack = 'trailer';
    this._bgmStep = 0;

    // Uplifting cinematic synth arpeggio + warm pad (C major 9 -> F major 7 -> Am9 -> G6)
    const chords = [
      [261.63, 329.63, 392.0, 587.33],
      [174.61, 261.63, 349.23, 440.0],
      [220.0, 261.63, 329.63, 493.88],
      [196.0, 246.94, 293.66, 392.0]
    ];
    const tick = () => {
      if (this.bgmMuted || this._activeTrack !== 'trailer') return;
      const b = this._ensureBgmBus();
      if (!b || b.ctx.state === 'suspended') return;
      const bar = Math.floor(this._bgmStep / 8) % chords.length;
      const sub = this._bgmStep % 8;
      const chord = chords[bar];
      if (sub === 0) {
        // Warm pad chord
        chord.slice(0, 3).forEach((f) => this._tone(f * 0.5, 1.5, 'sine', 0.024, 0, null, b.bus));
      }
      const arpNote = chord[sub % chord.length] * (sub >= 4 ? 2 : 1);
      this._tone(arpNote, 0.22, 'triangle', 0.032, 0, null, b.bus);
      if (sub % 2 === 0) {
        this._tone(chord[0] * 0.5, 0.14, 'sine', 0.028, 0, null, b.bus);
      }
      this._bgmStep += 1;
    };
    tick();
    this._bgmTimer = setInterval(tick, 220);
  }

  stopTrailerMusic() {
    if (this._queuedTrack === 'trailer') this._queuedTrack = null;
    if (this._activeTrack === 'trailer') this._stopBgmLoop();
  }

  startLabBgm() {
    this._queuedTrack = 'lab';
    if (this.bgmMuted) return;
    const setup = this._ensureBgmBus();
    if (!setup || setup.ctx.state === 'suspended') return;
    if (this._activeTrack === 'lab' && this._bgmTimer) return;
    this._stopBgmLoop();
    this._activeTrack = 'lab';
    this._bgmStep = 0;

    // Gentle, cozy scientific marimba/pad loop at subtle background level
    const melody = [
      392.0, 0, 493.88, 523.25, 0, 440.0, 392.0, 0,
      349.23, 0, 440.0, 523.25, 0, 587.33, 523.25, 0
    ];
    const bass = [130.81, 130.81, 174.61, 196.0];
    const tick = () => {
      if (this.bgmMuted || this._activeTrack !== 'lab') return;
      const b = this._ensureBgmBus();
      if (!b || b.ctx.state === 'suspended') return;
      const idx = this._bgmStep % melody.length;
      const note = melody[idx];
      if (idx % 4 === 0) {
        const bf = bass[Math.floor(idx / 4) % bass.length];
        this._tone(bf, 1.3, 'sine', 0.022, 0, null, b.bus);
      }
      if (note > 0) {
        this._tone(note, 0.34, 'sine', 0.026, 0, null, b.bus);
      }
      this._bgmStep += 1;
    };
    tick();
    this._bgmTimer = setInterval(tick, 420);
  }

  stopLabBgm() {
    if (this._queuedTrack === 'lab') this._queuedTrack = null;
    if (this._activeTrack === 'lab') this._stopBgmLoop();
  }

  playClick() {
    this._tone(540, 0.045, 'triangle', 0.07, 0, 620);
  }

  playPop() {
    this._tone(420, 0.07, 'sine', 0.1, 0, 740);
  }

  playCorrect(combo = 1) {
    const shift = Math.min(6, Math.max(0, combo - 1)) * 28;
    this._tone(523.25 + shift, 0.11, 'triangle', 0.12, 0);
    this._tone(659.25 + shift, 0.12, 'triangle', 0.12, 0.07);
    this._tone(783.99 + shift, 0.18, 'sine', 0.13, 0.14);
    this._tone(1046.5 + shift, 0.24, 'sine', 0.09, 0.20);
  }

  playWrong() {
    this._tone(290, 0.15, 'triangle', 0.11, 0, 230);
    this._tone(220, 0.22, 'sawtooth', 0.06, 0.11, 165);
  }

  playLevelUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this._tone(f, i === 3 ? 0.34 : 0.12, 'triangle', 0.13, i * 0.08));
  }

  playGiftOpen(isLimited = false) {
    const fanfare = isLimited
      ? [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5]
      : [440, 554.37, 659.25, 880];
    fanfare.forEach((f, i) => {
      this._tone(f, i === fanfare.length - 1 ? 0.38 : 0.11, 'triangle', 0.12, i * 0.065);
    });
    this._tone(1567.98, 0.32, 'sine', 0.08, fanfare.length * 0.065);
  }

  playPurchase() {
    this._tone(987.77, 0.07, 'sine', 0.11, 0, 1174.66);
    this._tone(1318.51, 0.16, 'triangle', 0.12, 0.065, 1567.98);
    this._tone(1975.53, 0.18, 'sine', 0.07, 0.12);
  }

  playHeart() {
    this._tone(660, 0.10, 'sine', 0.11, 0, 880);
    this._tone(880, 0.16, 'sine', 0.10, 0.08, 1046);
  }

  playWave() {
    this._tone(490, 0.09, 'sine', 0.09, 0, 650);
    this._tone(650, 0.10, 'sine', 0.09, 0.08, 780);
  }

  playReaction(kind) {
    if (kind === 'flame') {
      this._tone(220, 0.18, 'sawtooth', 0.05, 0, 340);
      this._tone(480, 0.22, 'sine', 0.07, 0.05, 620);
    } else if (kind === 'titration') {
      this._tone(740, 0.08, 'sine', 0.08, 0, 520);
      this._tone(620, 0.18, 'triangle', 0.09, 0.10, 880);
    } else {
      this._tone(390, 0.07, 'sine', 0.07, 0, 560);
      this._tone(560, 0.09, 'sine', 0.07, 0.08, 740);
    }
  }
}

export const sound = new SoundEngine();
