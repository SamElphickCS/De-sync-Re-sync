// All sound is synthesised with WebAudio, so there are no asset files.
import { settings, updateSettings } from './settings.js';

let actx = null, noiseBuf = null, masterGain = null;

function syncMasterGain() {
  if (!masterGain || !actx) return;
  masterGain.gain.setValueAtTime(settings.muted ? 0 : settings.volume, actx.currentTime);
}

export function getVolume() { return settings.volume; }
export function setVolume(v) {
  const clamped = Math.max(0, Math.min(1, Number(v) || 0));
  updateSettings({ volume: clamped });
  syncMasterGain();
  return clamped;
}

export function isMuted() { return settings.muted; }
export function setMuted(m) {
  updateSettings({ muted: Boolean(m) });
  syncMasterGain();
  return settings.muted;
}

export function audio() {
  if (!actx) {
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = actx.createGain();
      syncMasterGain();
      masterGain.connect(actx.destination);
      noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.5, actx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { actx = null; masterGain = null; }
  }
  if (actx && actx.state === 'suspended') actx.resume();
}

export function tone(f0, f1, dur, type = 'square', vol = 0.1, delay = 0) {
  if (!actx || !masterGain) return;
  const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(masterGain); o.start(t); o.stop(t + dur + 0.02);
}

export function sfxSnap() {
  if (!actx || !masterGain) return;
  const t = actx.currentTime, src = actx.createBufferSource(); src.buffer = noiseBuf;
  const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2;
  bp.frequency.setValueAtTime(5000, t); bp.frequency.exponentialRampToValueAtTime(120, t + 0.35);
  const g = actx.createGain();
  for (let i = 0; i < 8; i++) g.gain.setValueAtTime(i % 2 ? 0.05 : 0.6, t + i * 0.03);   // stutter gate
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  src.connect(bp).connect(g).connect(masterGain); src.start(t); src.stop(t + 0.45);
  tone(1400, 60, 0.28, 'square', 0.07);
  tone(700, 2200, 0.12, 'sawtooth', 0.04, 0.05);
}
export const sfxJump = () => tone(300, 520, 0.08, 'square', 0.025);
export const sfxButton = () => { tone(660, 990, 0.1, 'square', 0.06); tone(990, 1320, 0.1, 'square', 0.05, 0.08); };
export const sfxEchoButton = () => { tone(1320, 880, 0.12, 'triangle', 0.08); tone(1760, 1320, 0.12, 'triangle', 0.05, 0.06); };
export const sfxCorrupt = () => tone(90, 60, 0.3, 'sawtooth', 0.08);
export const sfxDoorOpen = () => tone(220, 440, 0.15, 'triangle', 0.12);
export const sfxDoorClose = () => tone(300, 80, 0.22, 'sawtooth', 0.08);
export const sfxWin = () => {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, f * 1.01, 0.18, 'square', 0.06, i * 0.08));
  tone(180, 960, 0.72, 'triangle', 0.06);
  tone(1320, 440, 0.28, 'sine', 0.07, 0.7);
};
export const sfxFail = () => tone(420, 40, 0.5, 'sawtooth', 0.1);
