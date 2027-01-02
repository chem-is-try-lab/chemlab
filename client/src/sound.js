/**
 * Procedural WebAudio SFX & BGM Engine (Cinematic Trailer Music, Cozy Lab BGM, and Game SFX).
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
    this._noiseBuffer = null;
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

  _voice(freq, dur = 0.35, opts = {}) {
    const {
      type = 'triangle',
      gain = 0.04,
      delay = 0,
      filterHz = 2800,
      detune = 0,
      attack = 0.018,
      harmonic = 0,
      dest = null
    } = opts;
    if (!dest && this.muted) return;
    const ctx = this._ensureCtx(Boolean(dest));
    if (!ctx) return;
    const now = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (detune) osc.detune.setValueAtTime(detune, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterHz, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(280, filterHz * 0.42), now + dur);

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(Math.max(0.0002, gain), now + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(filter);
    filter.connect(amp);
    amp.connect(dest || ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.04);

    if (harmonic > 0) {
      const hOsc = ctx.createOscillator();
      const hAmp = ctx.createGain();
      hOsc.type = 'sine';
      hOsc.frequency.setValueAtTime(freq * 2, now);
      hAmp.gain.setValueAtTime(0.0001, now);
      hAmp.gain.linearRampToValueAtTime(Math.max(0.0002, gain * harmonic), now + attack * 0.8);
      hAmp.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.65);
      hOsc.connect(hAmp);
      hAmp.connect(filter);
      hOsc.start(now);
      hOsc.stop(now + dur * 0.7 + 0.03);
    }
  }

  _noiseTick(dur = 0.045, gainVal = 0.012, hpHz = 5200, dest = null) {
    if (!dest && this.muted) return;
    const ctx = this._ensureCtx(Boolean(dest));
    if (!ctx) return;
    if (!this._noiseBuffer) {
      const len = Math.floor(ctx.sampleRate * 0.12);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this._noiseBuffer = buf;
    }
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(hpHz, now);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gainVal, now + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(hp);
    hp.connect(amp);
    amp.connect(dest || ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.01);
  }

  _ensureBgmBus() {
    const ctx = this._ensureCtx(true);
    if (!ctx) return null;
    if (!this._bgmGain) {
      const master = ctx.createGain();
      master.gain.value = 0.85;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 3400;
      filter.Q.value = 0.6;

      // Subtle warm delay/reverb shimmer
      const delay = ctx.createDelay(0.6);
      delay.delayTime.value = 0.22;
      const fb = ctx.createGain();
      fb.gain.value = 0.24;
      const wet = ctx.createGain();
      wet.gain.value = 0.22;
      const wetFilter = ctx.createBiquadFilter();
      wetFilter.type = 'lowpass';
      wetFilter.frequency.value = 1800;

      master.connect(filter);
      filter.connect(ctx.destination);

      filter.connect(delay);
      delay.connect(wetFilter);
      wetFilter.connect(fb);
      fb.connect(delay);
      wetFilter.connect(wet);
      wet.connect(ctx.destination);

      this._bgmGain = master;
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

    // 8-bar cinematic uplifting anthem (Cadd9 -> G/B -> Am9 -> Fmaj7 -> Dm9 -> G13 -> Fmaj7 -> Gsus4/G)
    const bars = [
      { bass: 130.81, pad: [261.63, 329.63, 392.00, 587.33], lead: [523.25, 0, 587.33, 659.25, 783.99, 0, 659.25, 587.33] },
      { bass: 123.47, pad: [246.94, 293.66, 392.00, 493.88], lead: [783.99, 0, 659.25, 587.33, 523.25, 0, 587.33, 0] },
      { bass: 110.00, pad: [220.00, 261.63, 329.63, 493.88], lead: [659.25, 0, 783.99, 880.00, 783.99, 0, 659.25, 523.25] },
      { bass: 87.31,  pad: [174.61, 261.63, 329.63, 440.00], lead: [587.33, 0, 659.25, 523.25, 440.00, 0, 523.25, 0] },
      { bass: 146.83, pad: [293.66, 349.23, 440.00, 523.25], lead: [659.25, 0, 698.46, 880.00, 783.99, 0, 659.25, 587.33] },
      { bass: 98.00,  pad: [196.00, 293.66, 349.23, 493.88], lead: [783.99, 0, 880.00, 987.77, 880.00, 0, 783.99, 659.25] },
      { bass: 87.31,  pad: [174.61, 261.63, 349.23, 523.25], lead: [880.00, 0, 783.99, 659.25, 783.99, 880.00, 1046.50, 0] },
      { bass: 98.00,  pad: [196.00, 261.63, 293.66, 392.00], lead: [987.77, 0, 880.00, 783.99, 783.99, 0, 659.25, 587.33] }
    ];

    const tick = () => {
      if (this.bgmMuted || this._activeTrack !== 'trailer') return;
      const b = this._ensureBgmBus();
      if (!b || b.ctx.state === 'suspended') return;
      const barIdx = Math.floor(this._bgmStep / 8) % bars.length;
      const sub = this._bgmStep % 8;
      const bar = bars[barIdx];

      // Lush detuned string pad on downbeat
      if (sub === 0) {
        bar.pad.forEach((f, idx) => {
          this._voice(f * 0.5, 1.55, {
            type: idx === 0 ? 'triangle' : 'sawtooth',
            gain: 0.014,
            filterHz: 1100,
            detune: idx % 2 === 0 ? -6 : 6,
            attack: 0.14,
            dest: b.bus
          });
        });
      }

      // Driving cinematic bass pulse (octave bounce)
      if (sub === 0 || sub === 3 || sub === 4 || sub === 6) {
        const oct = sub === 3 || sub === 6 ? 2 : 1;
        this._voice(bar.bass * oct * 0.5, 0.24, {
          type: 'triangle',
          gain: sub === 0 ? 0.048 : 0.032,
          filterHz: 620,
          attack: 0.01,
          dest: b.bus
        });
      }

      // Sparkling 8th-note crystal arpeggio
      const arpNote = bar.pad[sub % bar.pad.length] * (sub >= 4 ? 2 : 1);
      this._voice(arpNote, 0.2, {
        type: 'sine',
        gain: 0.022,
        filterHz: 3200,
        harmonic: 0.35,
        attack: 0.008,
        dest: b.bus
      });

      // Soaring bell/synth lead melody
      const leadNote = bar.lead[sub];
      if (leadNote > 0) {
        this._voice(leadNote, 0.36, {
          type: 'triangle',
          gain: 0.038,
          filterHz: 2600,
          harmonic: 0.28,
          attack: 0.015,
          dest: b.bus
        });
      }

      // Subtle rhythmic pulse (kick thump on 0 & 4, crisp brush on off-beats)
      if (sub === 0 || sub === 4) {
        this._tone(96, 0.11, 'sine', 0.045, 0, 42, b.bus);
      } else if (sub % 2 === 1) {
        this._noiseTick(0.035, 0.009, 5800, b.bus);
      }

      this._bgmStep += 1;
    };
    tick();
    this._bgmTimer = setInterval(tick, 185);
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

    // 8-bar upbeat cozy scientific Rhodes + marimba groove
    const bars = [
      { bass: 174.61, chord: [349.23, 440.00, 523.25, 659.25], mel: [523.25, 0, 659.25, 587.33, 0, 523.25, 440.00, 0] }, // Fmaj7
      { bass: 196.00, chord: [392.00, 493.88, 587.33, 659.25], mel: [587.33, 0, 659.25, 783.99, 0, 659.25, 587.33, 0] }, // G6
      { bass: 164.81, chord: [329.63, 392.00, 493.88, 587.33], mel: [659.25, 0, 783.99, 659.25, 587.33, 0, 493.88, 0] }, // Em7
      { bass: 110.00, chord: [220.00, 329.63, 392.00, 493.88], mel: [523.25, 0, 587.33, 659.25, 0, 523.25, 440.00, 0] }, // Am9
      { bass: 146.83, chord: [293.66, 349.23, 440.00, 523.25], mel: [440.00, 523.25, 587.33, 0, 659.25, 0, 587.33, 0] }, // Dm9
      { bass: 196.00, chord: [392.00, 493.88, 587.33, 698.46], mel: [783.99, 0, 698.46, 659.25, 587.33, 0, 493.88, 0] }, // G13
      { bass: 130.81, chord: [261.63, 329.63, 392.00, 493.88], mel: [523.25, 0, 659.25, 783.99, 880.00, 0, 783.99, 659.25] }, // Cmaj9
      { bass: 130.81, chord: [261.63, 349.23, 440.00, 493.88], mel: [659.25, 0, 587.33, 523.25, 440.00, 0, 392.00, 0] }  // C9sus
    ];

    const tick = () => {
      if (this.bgmMuted || this._activeTrack !== 'lab') return;
      const b = this._ensureBgmBus();
      if (!b || b.ctx.state === 'suspended') return;
      const barIdx = Math.floor(this._bgmStep / 8) % bars.length;
      const sub = this._bgmStep % 8;
      const bar = bars[barIdx];

      // Warm electric-piano chord stab on beat 1 and gentle syncopated comp on beat 3.5
      if (sub === 0 || sub === 5) {
        const dur = sub === 0 ? 1.1 : 0.48;
        const g = sub === 0 ? 0.015 : 0.011;
        bar.chord.forEach((f, i) => {
          this._voice(f * 0.5, dur, {
            type: 'sine',
            gain: g,
            harmonic: 0.25,
            filterHz: 1500,
            attack: 0.02 + i * 0.006,
            dest: b.bus
          });
        });
      }

      // Warm walking bassline (root on 0, fifth on 4)
      if (sub === 0 || sub === 4) {
        const bf = sub === 0 ? bar.bass * 0.5 : bar.bass * 0.75;
        this._voice(bf, 0.55, {
          type: 'triangle',
          gain: 0.028,
          filterHz: 520,
          attack: 0.018,
          dest: b.bus
        });
      }

      // Playful marimba/kalimba melody
      const note = bar.mel[sub];
      if (note > 0) {
        this._voice(note, 0.34, {
          type: 'sine',
          gain: 0.028,
          harmonic: 0.45,
          filterHz: 2400,
          attack: 0.008,
          dest: b.bus
        });
      }

      // Soft lo-fi brush tick on 2 & 6
      if (sub === 2 || sub === 6) {
        this._noiseTick(0.032, 0.006, 6200, b.bus);
      }

      this._bgmStep += 1;
    };
    tick();
    this._bgmTimer = setInterval(tick, 270);
  }

  stopLabBgm() {
    if (this._queuedTrack === 'lab') this._queuedTrack = null;
    if (this._activeTrack === 'lab') this._stopBgmLoop();
  }

  playClick() {
    this._tone(560, 0.045, 'triangle', 0.065, 0, 640);
  }

  playPop() {
    this._tone(440, 0.075, 'sine', 0.095, 0, 760);
  }

  playCorrect(combo = 1) {
    const shift = Math.min(6, Math.max(0, combo - 1)) * 28;
    this._voice(523.25 + shift, 0.14, { type: 'triangle', gain: 0.11, harmonic: 0.3 });
    this._voice(659.25 + shift, 0.15, { type: 'triangle', gain: 0.11, delay: 0.065, harmonic: 0.3 });
    this._voice(783.99 + shift, 0.2, { type: 'sine', gain: 0.12, delay: 0.13, harmonic: 0.35 });
    this._voice(1046.5 + shift, 0.28, { type: 'sine', gain: 0.09, delay: 0.19, harmonic: 0.4 });
  }

  playWrong() {
    this._tone(290, 0.15, 'triangle', 0.10, 0, 230);
    this._tone(215, 0.24, 'triangle', 0.08, 0.11, 160);
  }

  playLevelUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      this._voice(f, i === notes.length - 1 ? 0.44 : 0.14, {
        type: 'triangle',
        gain: 0.11,
        delay: i * 0.075,
        harmonic: 0.35
      });
    });
  }

  playGiftOpen(isLimited = false) {
    const fanfare = isLimited
      ? [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5]
      : [440, 554.37, 659.25, 880];
    fanfare.forEach((f, i) => {
      this._voice(f, i === fanfare.length - 1 ? 0.38 : 0.12, {
        type: 'triangle',
        gain: 0.11,
        delay: i * 0.065,
        harmonic: 0.3
      });
    });
    this._voice(1567.98, 0.34, { type: 'sine', gain: 0.08, delay: fanfare.length * 0.065 });
  }

  playPurchase() {
    this._voice(987.77, 0.09, { type: 'sine', gain: 0.10, harmonic: 0.25 });
    this._voice(1318.51, 0.16, { type: 'triangle', gain: 0.11, delay: 0.06, harmonic: 0.3 });
    this._voice(1975.53, 0.22, { type: 'sine', gain: 0.07, delay: 0.12 });
  }

  playHeart() {
    this._tone(660, 0.10, 'sine', 0.10, 0, 880);
    this._tone(880, 0.16, 'sine', 0.09, 0.08, 1046);
  }

  playWave() {
    this._tone(490, 0.09, 'sine', 0.085, 0, 650);
    this._tone(650, 0.10, 'sine', 0.085, 0.08, 780);
  }

  playReaction(kind) {
    if (kind === 'flame') {
      this._tone(220, 0.18, 'sawtooth', 0.045, 0, 340);
      this._tone(480, 0.22, 'sine', 0.065, 0.05, 620);
    } else if (kind === 'titration') {
      this._tone(740, 0.08, 'sine', 0.075, 0, 520);
      this._tone(620, 0.18, 'triangle', 0.085, 0.10, 880);
    } else {
      this._tone(390, 0.07, 'sine', 0.065, 0, 560);
      this._tone(560, 0.09, 'sine', 0.065, 0.08, 740);
    }
  }

  playArcadeBasketball() {
    this._tone(160, 0.09, 'sine', 0.12, 0, 95);
    this._tone(520, 0.06, 'triangle', 0.09, 0.10, 680);
    this._voice(880, 0.16, { type: 'triangle', gain: 0.11, delay: 0.18, harmonic: 0.3 });
    this._voice(1174.66, 0.22, { type: 'sine', gain: 0.10, delay: 0.25, harmonic: 0.3 });
  }

  playClawMachine() {
    const jingle = [523.25, 659.25, 783.99, 659.25, 1046.5];
    jingle.forEach((f, i) => {
      this._voice(f, 0.11, { type: 'square', gain: 0.045, delay: i * 0.065, harmonic: 0.2 });
    });
    this._tone(240, 0.18, 'sawtooth', 0.035, 0.08, 320);
  }

  playVendingMachine() {
    this._voice(1567.98, 0.08, { type: 'sine', gain: 0.09, harmonic: 0.2 });
    this._voice(2093.0, 0.10, { type: 'sine', gain: 0.08, delay: 0.06 });
    this._tone(135, 0.14, 'triangle', 0.13, 0.18, 78);
    this._tone(190, 0.09, 'sine', 0.09, 0.25, 120);
  }

  playVinylChime() {
    this._tone(260, 0.04, 'triangle', 0.05, 0, 190);
    this._voice(440, 0.28, { type: 'sine', gain: 0.09, delay: 0.05, harmonic: 0.3 });
    this._voice(554.37, 0.28, { type: 'sine', gain: 0.08, delay: 0.11, harmonic: 0.3 });
    this._voice(659.25, 0.34, { type: 'triangle', gain: 0.08, delay: 0.17, harmonic: 0.35 });
  }

  playGachapon() {
    this._tone(420, 0.04, 'triangle', 0.07, 0, 480);
    this._tone(480, 0.04, 'triangle', 0.07, 0.07, 540);
    this._tone(540, 0.04, 'triangle', 0.07, 0.14, 620);
    this._voice(987.77, 0.18, { type: 'sine', gain: 0.11, delay: 0.21, harmonic: 0.35 });
  }

  playEspressoSteam() {
    if (!this.ctx || this.muted) return;
    try {
      const dur = 0.28;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.45));
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 3200;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.06;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
    } catch {
      // ignore audio context failure
    }
    this._voice(1174.66, 0.12, { type: 'sine', gain: 0.07, delay: 0.20 });
  }

  playProjectorClick() {
    this._tone(780, 0.035, 'square', 0.045, 0, 420);
    this._tone(210, 0.20, 'sine', 0.05, 0.04, 240);
  }

  playRocketLaunch() {
    this._tone(120, 0.34, 'sawtooth', 0.055, 0, 420);
    this._voice(523.25, 0.14, { type: 'triangle', gain: 0.09, delay: 0.12 });
    this._voice(783.99, 0.22, { type: 'sine', gain: 0.09, delay: 0.20 });
  }

  playSpaceChime() {
    [659.25, 987.77, 1318.51, 1567.98].forEach((f, i) => {
      this._voice(f, 0.24, { type: 'sine', gain: 0.085, delay: i * 0.06, harmonic: 0.35 });
    });
  }

  playUfoWarble() {
    this._tone(420, 0.14, 'sine', 0.085, 0, 680);
    this._tone(680, 0.14, 'sine', 0.085, 0.12, 420);
    this._tone(480, 0.18, 'triangle', 0.08, 0.24, 880);
  }

  playPianoArpeggio() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._voice(f, 0.22, { type: 'triangle', gain: 0.095, delay: i * 0.07, harmonic: 0.3 });
    });
  }

  playDjScratch() {
    this._tone(280, 0.06, 'sawtooth', 0.05, 0, 520);
    this._tone(520, 0.06, 'sawtooth', 0.05, 0.07, 220);
    this._voice(440, 0.14, { type: 'triangle', gain: 0.09, delay: 0.14 });
  }

  playPinballBumper() {
    this._voice(880, 0.08, { type: 'square', gain: 0.045, harmonic: 0.2 });
    this._voice(1174.66, 0.08, { type: 'square', gain: 0.045, delay: 0.06 });
    this._voice(1567.98, 0.14, { type: 'triangle', gain: 0.09, delay: 0.12 });
  }

  playPopcornPop() {
    this._tone(620, 0.04, 'triangle', 0.08, 0, 920);
    this._tone(740, 0.04, 'triangle', 0.08, 0.08, 1080);
    this._tone(680, 0.05, 'triangle', 0.08, 0.16, 1200);
  }

  playMagicBubble() {
    this._tone(340, 0.09, 'sine', 0.085, 0, 620);
    this._tone(460, 0.10, 'sine', 0.085, 0.09, 860);
    this._voice(1046.5, 0.20, { type: 'sine', gain: 0.08, delay: 0.18 });
  }

  playRobotBeep() {
    this._voice(987.77, 0.07, { type: 'square', gain: 0.04 });
    this._voice(1318.51, 0.09, { type: 'square', gain: 0.04, delay: 0.09 });
    this._voice(1567.98, 0.12, { type: 'triangle', gain: 0.07, delay: 0.18 });
  }
}

export const sound = new SoundEngine();
