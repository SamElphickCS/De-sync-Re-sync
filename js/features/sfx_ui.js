// Interface sounds: title/menu/restart/end screen, level title, P2 console button. Audio only.
import { S } from '../state.js';
import { on } from '../events.js';
import { play } from '../sfx.js';
import '../hud.js';   // creates #stageTag before we observe it

const typing = t => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

let prev = S.state, viaMenuKey = false;
export function tick() {
  const s = S.state;
  if (s === prev) return;
  const was = prev; prev = s;
  if (was === 'menu' && s === 'play') {
    if (viaMenuKey) play('ui.close', { vol: 0.25 });
    play('ui.confirm', { vol: 0.3 }); play('phaser.up', { vol: 0.3, delay: 0.05 });
    viaMenuKey = false;
  } else if (s === 'menu' && was === 'play') {
    viaMenuKey = true; play('ui.open', { vol: 0.28 });
  } else if (s === 'end') {
    viaMenuKey = false; play('powerup', { vol: 0.4 });
  }
}

window.addEventListener('keydown', e => {
  if (e.repeat || typing(e.target) || S.bossPopup) return;
  if (e.code === 'KeyR' && S.state === 'play') play('ui.back', { vol: 0.25 });
  else if (e.code === 'KeyR' && S.state === 'end') play('ui.switch', { vol: 0.25 });
});

// level name appears bottom-right
const tag = document.getElementById('stageTag');
if (tag) {
  let shown = false;
  new MutationObserver(() => {
    const now = tag.classList.contains('show');
    if (now && !shown && S.state === 'play') play('ui.select', { vol: 0.18 });
    shown = now;
  }).observe(tag, { attributes: true, attributeFilter: ['class'] });
}

const p2 = document.getElementById('openP2');
if (p2) p2.addEventListener('click', () => play('ui.click', { vol: 0.25 }));
