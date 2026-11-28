export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, endFreq, duration, type = 'sine', gainVal = 0.12, delay = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  glitchTap(charge = 0.4) {
    const base = 240 + charge * 460;
    this._tone(base, base * 1.4, 0.07, 'sawtooth', 0.08);
    this._tone(base * 0.5, base * 0.35, 0.05, 'square', 0.05, 0.015);
  }

  desyncBreach() {
    this._tone(180, 760, 0.14, 'sawtooth', 0.13);
    this._tone(620, 290, 0.18, 'square', 0.09, 0.06);
  }

  resync() {
    this._tone(540, 260, 0.12, 'triangle', 0.1);
  }

  rubberLaunch() {
    this._tone(160, 880, 0.24, 'triangle', 0.15);
    this._tone(320, 140, 0.16, 'sine', 0.08, 0.04);
  }

  teleport() {
    this._tone(880, 240, 0.15, 'sine', 0.12);
    this._tone(440, 1120, 0.15, 'triangle', 0.09, 0.04);
  }

  jump(airIndex = 0) {
    const f = 260 + airIndex * 130;
    this._tone(f, f * 1.75, 0.13, 'triangle', 0.09);
  }

  switchClick(active = true) {
    this._tone(active ? 520 : 340, active ? 780 : 240, 0.07, 'square', 0.07);
  }

  gateUnlock() {
    this._tone(420, 630, 0.11, 'triangle', 0.1);
    this._tone(630, 940, 0.14, 'triangle', 0.09, 0.07);
  }

  pulse() {
    this._tone(740, 320, 0.12, 'sawtooth', 0.09);
  }

  bossHit(crit = false) {
    this._tone(crit ? 220 : 160, 70, 0.18, 'sawtooth', crit ? 0.16 : 0.12);
    if (crit) this._tone(880, 440, 0.16, 'square', 0.08, 0.02);
  }

  dodge() {
    this._tone(680, 1160, 0.14, 'sine', 0.11);
  }

  hurt() {
    this._tone(190, 65, 0.24, 'sawtooth', 0.15);
  }

  stageClear() {
    this._tone(440, 440, 0.12, 'triangle', 0.1, 0);
    this._tone(554, 554, 0.12, 'triangle', 0.1, 0.09);
    this._tone(659, 659, 0.16, 'triangle', 0.11, 0.18);
    this._tone(880, 880, 0.26, 'sine', 0.12, 0.27);
  }

  victory() {
    const notes = [440, 554, 659, 880, 1108];
    notes.forEach((n, i) => this._tone(n, n, 0.22, 'triangle', 0.11, i * 0.1));
  }
}
