// Boss-fight music: media/boss_music.mp3 (Clash Royale OST "Sudden Death", (c) Supercell; used with permission,
// see media/CREDITS.md). Also accepts .ogg / .m4a / .wav at the same path. With no file present the fight is silent.
// Plays (looped) during the KERNEL PANIC fight; volume follows features/boss.js musicIntensity():
//   1 duel · 2 boss fight · 3 finale. Fades out when the fight ends or the game pauses. B toggles music.
import { S } from '../state.js';
import { getAudio } from '../audio.js';
import { on } from '../events.js';
import { musicIntensity } from './boss.js';

const FILES = ['media/boss_music.mp3', 'media/boss_music.ogg', 'media/boss_music.m4a', 'media/boss_music.wav'];
const VOLUME = [0, 0.55, 0.8, 1.0];        // by intensity

let ctxRef = null, gain = null, buffer = null, loadState = 'idle', source = null, enabled = true;

async function load(ctx) {
  loadState = 'loading';
  for (const f of FILES) {
    try {
      const r = await fetch(f, { cache: 'no-store' });
      if (!r.ok) continue;
      buffer = await ctx.decodeAudioData(await r.arrayBuffer());
      loadState = 'ready';
      return;
    } catch (e) { /* try the next format */ }
  }
  loadState = 'missing';
}

on('key', ({ code }) => { if (code === 'KeyB') enabled = !enabled; });
// the boss death sequence wants dead silence, not a fade
on('musicCut', () => {
  if (!source || !ctxRef) return;
  gain.gain.cancelScheduledValues(ctxRef.currentTime); gain.gain.setValueAtTime(0, ctxRef.currentTime);
  source.stop(); source.disconnect(); source = null;
});

export function tick() {
  const { ctx } = getAudio();
  if (!ctx) return;                                    // no audio until the player has clicked/pressed something
  if (ctxRef !== ctx) { ctxRef = ctx; gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination); }

  const want = enabled && (S.state === 'play' || S.state === 'replay') ? musicIntensity() : 0;
  if (want > 0 && loadState === 'idle') load(ctx);     // only look for the file once a fight actually starts

  const now = ctx.currentTime;
  if (want > 0 && buffer && !source) {
    source = ctx.createBufferSource(); source.buffer = buffer; source.loop = true;
    source.connect(gain); source.start();
  }
  gain.gain.setTargetAtTime(VOLUME[want] || 0, now, want > 0 ? 0.3 : 0.4);
  if (want === 0 && source && gain.gain.value < 0.003) { source.stop(); source.disconnect(); source = null; }   // restart from the top next fight
}

// test hook
window.__oosMusic = { get loadState() { return loadState; }, get playing() { return !!source; } };
