// Health bar HUD (bottom-left) + red edge flash when you take damage. Health logic lives in ../health.js.
import { S } from '../state.js';
import { on } from '../events.js';
import { MAX_HP } from '../health.js';

const style = document.createElement('style');
style.textContent = `
  #hpWrap { position:fixed; left:50%; transform:translateX(-50%); bottom:22px; width:360px; max-width:calc(100% - 32px); pointer-events:none;
    text-align:center; font-size:11px; letter-spacing:.2em; color:#e8fbff; display:none; }
  #hpBar { height:10px; border:1px solid #00ff88; margin-top:4px; }
  #hpFill { height:100%; width:100%; background:#00ff88; box-shadow:0 0 10px #00ff88; transition:width .15s; }
  #hpWrap.low #hpBar { border-color:#ffb800; } #hpWrap.low #hpFill { background:#ffb800; box-shadow:0 0 10px #ffb800; }
  #hpWrap.crit #hpBar { border-color:#ff0055; } #hpWrap.crit #hpFill { background:#ff0055; box-shadow:0 0 12px #ff0055; }
  #hpWrap.hit { animation: hpshake .25s steps(3) 1; }
  @keyframes hpshake { 0%{transform:translate(calc(-50% + 4px),0)} 50%{transform:translate(calc(-50% - 4px),1px)} 100%{transform:translateX(-50%)} }
  #hurtFlash { position:fixed; inset:0; pointer-events:none; opacity:0; transition:opacity .4s;
    box-shadow: inset 0 0 140px 40px rgba(255,0,85,.75); }`;
document.head.appendChild(style);

const wrap = document.createElement('div'); wrap.id = 'hpWrap';
wrap.innerHTML = '<div id="hpLabel">HP 100</div><div id="hpBar"><div id="hpFill"></div></div>';
document.body.appendChild(wrap);
const flash = document.createElement('div'); flash.id = 'hurtFlash'; document.body.appendChild(flash);
const fill = wrap.querySelector('#hpFill'), label = wrap.querySelector('#hpLabel');

let flashTimer = 0;
on('hurt', () => {
  flash.style.transition = 'none'; flash.style.opacity = 1;
  void flash.offsetWidth; flash.style.transition = 'opacity .4s';
  clearTimeout(flashTimer); flashTimer = setTimeout(() => { flash.style.opacity = 0; }, 60);
  wrap.classList.remove('hit'); void wrap.offsetWidth; wrap.classList.add('hit');
});

export function tick() {
  const show = S.L && (S.state === 'play' || S.state === 'won' || S.state === 'replay');
  wrap.style.display = show ? 'block' : 'none';
  if (!show) return;
  const r = Math.max(0, S.hp) / MAX_HP;
  fill.style.width = (r * 100).toFixed(1) + '%';
  label.textContent = `HP ${Math.ceil(S.hp)}`;
  wrap.classList.toggle('low', r <= 0.5 && r > 0.25);
  wrap.classList.toggle('crit', r <= 0.25);
}
