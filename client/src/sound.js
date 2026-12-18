/**
 * Lightweight WebAudio procedural SFX engine (Duolingo + Animal Crossing cozy audio cues).
 * Unlocks automatically on the first user gesture and persists mute preference in localStorage.
 */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      this.muted = localStorage.getItem('chemlab_muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  _ensureCtx() {
    if (this.muted || typeof window === 'undefined') return null;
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

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem('chemlab_muted', this.muted ? '1' : '0');
    } catch {}
    if (!this.muted) this.playPop();
    return this.muted;
  }

  _tone(freq, dur = 0.1, type = 'sine', gainVal = 0.11, delay = 0, slideTo = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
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
    this._tone(783.99 + shift, 0.20, 'sine', 0.13, 0.14);
  }

  playWrong() {
    this._tone(310, 0.14, 'triangle', 0.11, 0, 250);
    this._tone(245, 0.18, 'triangle', 0.10, 0.10, 195);
  }

  playLevelUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this._tone(f, i === 3 ? 0.34 : 0.12, 'triangle', 0.13, i * 0.08));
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
