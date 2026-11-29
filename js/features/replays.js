// Death replays (OFF by default, P toggles): after you die, a fast replay of your last few seconds
// plays from an orbiting camera while your echo spins smugly. Any key skips.
import { S } from '../state.js';
import { on } from '../events.js';
import { banner } from '../hud.js';
import { cameraOverride } from '../visuals.js';
import { play } from '../sfx.js';
import { player, ghost, ghostBody } from '../scene.js';

let enabled = false, pending = null, playing = null;

const style = document.createElement('style');
style.textContent = `
  #replayTag { position:fixed; top:64px; left:50%; transform:translateX(-50%); color:#ff0055; font-size:20px;
    letter-spacing:.4em; text-align:center; pointer-events:none; display:none; }
  #replayTag small { display:block; color:#e8fbff; opacity:.6; font-size:11px; letter-spacing:.2em; margin-top:6px; }`;
document.head.appendChild(style);
const tag = document.createElement('div'); tag.id = 'replayTag';
tag.innerHTML = 'REPLAY ▶▶<small>ANY KEY TO SKIP · P TURNS REPLAYS OFF</small>';
document.body.appendChild(tag);

on('key', ({ code }) => {
  if (code === 'KeyP') { enabled = !enabled; banner(enabled ? 'REPLAYS ON' : 'REPLAYS OFF', 800); if (!enabled) stop(); return; }
  if (playing) stop();
});

// 'fail' fires before the level resets, so the history is still the run you just died in
on('fail', ({ reason }) => {
  if (!enabled || S.history.length < 2) return;
  pending = { path: S.history.map(h => ({ ...h })), echo: { ...S.echo }, death: S.pos.clone(), reason };
});

on('levelStart', () => {
  if (!pending) return;
  playing = { ...pending, t: 0 }; pending = null;
  const span = playing.path[playing.path.length - 1].t - playing.path[0].t;
  playing.dur = Math.min(1.8, Math.max(0.6, span / 2));   // ~2x speed
  S.state = 'replay';
  play('phaser.down', { vol: 0.3 }); play('ui.scratch', { vol: 0.25, delay: 0.05 });
  tag.style.display = 'block';
  const d = playing.death;
  cameraOverride.fn = cam => {
    const a = 0.6 + playing.t * 0.7;
    cam.position.set(d.x + 7 * Math.sin(a), d.y + 4, d.z + 7 * Math.cos(a));
    cam.lookAt(d.x, d.y + 1, d.z);
  };
});

function stop() {
  if (playing) play('ui.click', { vol: 0.25 });
  playing = null; cameraOverride.fn = null; tag.style.display = 'none';
  ghostBody.rotation.y = 0;
  if (S.state === 'replay') S.state = 'play';
}

export function tick(dt) {
  if (!playing) return;
  playing.t += dt;
  const p = playing.path, k = Math.min(1, playing.t / playing.dur);
  const tt = p[0].t + k * (p[p.length - 1].t - p[0].t);
  let i = 1; while (i < p.length - 1 && p[i].t < tt) i++;
  const a = p[i - 1], b = p[i], f = b.t > a.t ? (tt - a.t) / (b.t - a.t) : 1;
  player.position.set(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f);
  player.visible = !(k >= 1 && Math.floor(playing.t * 12) % 2);      // blink at the moment of death
  ghost.position.set(playing.echo.x, playing.echo.y, playing.echo.z);
  ghostBody.rotation.y = playing.t * 6;                                // smug victory spin
  if (playing.t > playing.dur + 0.7) stop();
}
