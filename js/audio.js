// All sound is synthesised with WebAudio, so there are no asset files.
import { play } from './sfx.js';   // circular import with sfx.js: only call play() inside function bodies
let actx = null, noiseBuf = null;

export function audio() {
  if (!actx) {
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.5, actx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { actx = null; }
  }
  if (actx && actx.state === 'suspended') actx.resume();
}

// shared context/noise for other synths (e.g. the boss music); null until the first user gesture
export const getAudio = () => ({ ctx: actx, noise: noiseBuf });

export function tone(f0, f1, dur, type = 'square', vol = 0.1, delay = 0) {
  if (!actx) return;
  const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
}

export function sfxSnap() {
  if (!actx) return;
  const t = actx.currentTime, src = actx.createBufferSource(); src.buffer = noiseBuf;
  const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2;
  bp.frequency.setValueAtTime(5000, t); bp.frequency.exponentialRampToValueAtTime(120, t + 0.35);
  const g = actx.createGain();
  for (let i = 0; i < 8; i++) g.gain.setValueAtTime(i % 2 ? 0.05 : 0.6, t + i * 0.03);   // stutter gate
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  src.connect(bp).connect(g).connect(actx.destination); src.start(t); src.stop(t + 0.45);
  tone(1400, 60, 0.28, 'square', 0.05);
  tone(700, 2200, 0.12, 'sawtooth', 0.03, 0.05);
  play('phaser.down', { vol: 0.35, jitter: 0.05 });
  play('ui.glitch', { vol: 0.3, delay: 0.03, jitter: 0.1 });
  play('zap', { vol: 0.18, delay: 0.1, rate: 1.2, jitter: 0.1 });
}
export const sfxJump = () => {
  tone(300, 520, 0.08, 'square', 0.015);
  play('phase.jump', { vol: 0.14, jitter: 0.12 });
  play('cloth', { vol: 0.12, jitter: 0.15 });
};
export const sfxButton = () => {
  tone(660, 990, 0.1, 'square', 0.03); tone(990, 1320, 0.1, 'square', 0.025, 0.08);
  play('metal.click', { vol: 0.4, jitter: 0.06 });
  play('ui.switch', { vol: 0.3, delay: 0.02, jitter: 0.06 });
  play('ui.confirm', { vol: 0.2, delay: 0.08 });
};
export const sfxEchoButton = () => {
  tone(1320, 880, 0.12, 'triangle', 0.05); tone(1760, 1320, 0.12, 'triangle', 0.035, 0.06);
  play('ui.glitch', { vol: 0.25, rate: 1.25, jitter: 0.06 });
  play('pep', { vol: 0.25, delay: 0.05, rate: 1.3, jitter: 0.05 });
  play('metal.click', { vol: 0.2, rate: 1.4 });
};
export const sfxCorrupt = () => {
  tone(90, 60, 0.3, 'sawtooth', 0.07);
  tone(400, 50, 0.35, 'square', 0.03, 0.02);
  play('ui.error', { vol: 0.35, jitter: 0.05 });
  play('zap.down', { vol: 0.4, delay: 0.04 });
};
export const sfxDoorOpen = () => {
  tone(220, 440, 0.15, 'triangle', 0.06);
  tone(70, 110, 0.35, 'sine', 0.12);          // low thump
  play('door.scifiOpen', { vol: 0.4, jitter: 0.05 });
  play('thruster', { vol: 0.12, rate: 0.8, duration: 0.5, jitter: 0.05 });
};
export const sfxDoorClose = () => {
  tone(300, 80, 0.22, 'sawtooth', 0.04);
  tone(90, 50, 0.3, 'sine', 0.14);            // low thump
  play('door.scifiClose', { vol: 0.4, jitter: 0.05 });
  play('thruster', { vol: 0.1, rate: 0.7, duration: 0.4, jitter: 0.05 });
};
export const sfxWin = () => {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, f * 1.01, 0.18, 'square', 0.04, i * 0.08));
  tone(180, 960, 0.72, 'triangle', 0.06);
  tone(1320, 440, 0.28, 'sine', 0.07, 0.7);
  play('powerup', { vol: 0.45 });
  play('tone.up', { vol: 0.25, delay: 0.1 });
};
// reason is optional (game.js fail() could pass 'SPIKED' | 'LASERED' | 'DESYNCED' | 'CORRUPTED' | 'OVERLOAD')
export const sfxFail = (reason) => {
  tone(420, 40, 0.5, 'sawtooth', 0.07);
  if (reason === 'LASERED') { play('zap.down', { vol: 0.45 }); play('laser.large', { vol: 0.3, delay: 0.02 }); }
  else if (reason === 'SPIKED') { play('impact.metal', { vol: 0.5 }); play('knife.draw', { vol: 0.25, delay: 0.02 }); }
  else if (reason === 'DESYNCED') { tone(900, 40, 0.8, 'sine', 0.08); play('phaser.down', { vol: 0.45 }); }
  else if (reason === 'OVERLOAD' || reason === 'CORRUPTED') { play('explosion.low', { vol: 0.5 }); play('ui.error', { vol: 0.3, delay: 0.05 }); }
  else play('explosion.low', { vol: 0.55 });
  play('impact.heavy', { vol: 0.4, delay: 0.02 });
  play('ui.glitch', { vol: 0.3, delay: 0.1 });
};
