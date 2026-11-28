// SYNCY: a relentlessly cheerful corporate narrator. Speaks with the browser's text-to-speech;
// the subtitles drift out of sync with the voice (worse as your desync rises, and at high desync
// they show the PREVIOUS line). N toggles it.
import { S } from '../state.js';
import { on, emit } from '../events.js';
import { glitchConfig } from '../glitchConfig.js';
import { settings, updateSettings } from '../settings.js';

const pick = a => a[Math.floor(Math.random() * a.length)];

const INTROS = [
  'Welcome to Out of Sync! Your echo is a valued member of the team. Please do not leave it behind.',
  'Gravity is one of our core company values. Try not to disrupt it!',
  'Stairs are a great way to stay active! Or, you could just not.',
  'Leap of faith! Just a reminder that our insurance does not cover spikes.',
  'Your echo is doing amazing work today. Make sure it gets the credit!',
  'Lasers are a fun team-building exercise!',
  'This bridge only exists when you believe in yourself. And by yourself, we mean your past self.',
  'Momentum is a renewable resource! Please recycle it.',
  'Final level! Everything is fine. Everything is completely, totally fine.',
];
const LINES = {
  SPIKED: ['Ouch! That looked productive!', 'Spikes are just pointy feedback!', 'Have you considered not landing on those?'],
  LASERED: ['You\'ve been lasered! Remember to hydrate.', 'That beam was a learning opportunity!', 'Lasers: they\'re hot, and so is your work ethic!'],
  CORRUPTED: ['Oops! You snapped into a corrupted echo. Have you tried being less corrupted?', 'Your past self had a bad day. Now so do you!'],
  OVERLOAD: ['Whoa there! Please take a mindful moment between snaps.', 'Desync overload! Let\'s circle back on that.'],
  DESYNCED: ['Falling is just flying with commitment!', 'And down you go! Love the enthusiasm.'],
  win: ['Great job! You\'ve been promoted to the next level!', 'Synced! Your manager has been notified.', 'Wonderful! That\'s what we call synergy!'],
  snap: ['Wheee!', 'Back to the past! Love that for you.', 'Time is a flat circle! Please stay inside it.'],
  corrupt: ['Heads up! Your echo is feeling a little unwell.', 'Your echo is corrupted. Please do not touch it.'],
  idle: ['Just a reminder: standing still is not a valid strategy. Unless it is.', 'Are you still there? Blink twice if you need a break.'],
  crash: ['Uh oh! Please remain calm. Crashing is a normal part of personal growth.'],
  crashRecovered: ['We have no record of that crash. Please continue being productive!'],
};

// ---- subtitle element ----
const style = document.createElement('style');
style.textContent = `
  #subtitle { position:fixed; left:50%; bottom:150px; transform:translateX(-50%); max-width:min(720px, calc(100% - 32px));
    padding:8px 14px; background:rgba(11,14,20,.75); border:1px solid rgba(0,240,255,.35); border-radius:4px;
    font-size:15px; line-height:1.5; text-align:center; pointer-events:none; opacity:0; transition:opacity .15s; }
  #subtitle b { color:#ffb800; letter-spacing:.15em; margin-right:8px; }`;
document.head.appendChild(style);
const sub = document.createElement('div'); sub.id = 'subtitle'; document.body.appendChild(sub);
let subTimer = 0;
function showSub(text, dur) {
  sub.innerHTML = '<b>SYNCY™</b>'; sub.appendChild(document.createTextNode(text));
  sub.style.opacity = 1;
  clearTimeout(subTimer); subTimer = setTimeout(() => sub.style.opacity = 0, dur * 1000 + 600);
}
const glitchText = (txt, p) => txt.replace(/[a-z]/gi, c => Math.random() < p ? '█' : c);

// ---- voice ----
const synth = window.speechSynthesis;
let voice = null;
function pickVoice() {
  const vs = synth ? synth.getVoices() : [];
  voice = vs.find(v => /^en/i.test(v.lang) && /female|samantha|zira|serena|karen|moira|uk english/i.test(v.name))
       || vs.find(v => /^en/i.test(v.lang)) || null;
}
if (synth) { pickVoice(); synth.addEventListener?.('voiceschanged', pickVoice); }

let enabled = settings.narratorEnabled, busyUntil = 0, lastLine = '';

export function isNarratorEnabled() {
  return enabled;
}

export function setNarratorEnabled(next, { announce = true } = {}) {
  enabled = Boolean(next);
  updateSettings({ narratorEnabled: enabled });
  if (synth) synth.cancel();
  if (announce) {
    showSub(enabled ? 'Narrator on! I missed you!' : 'Narrator muted. I\'ll be here if you need me. Watching.', 1.2);
  }
  emit('narratorChange', { enabled });
  return enabled;
}

export function say(text, priority = 1) {
  if (!enabled || !text) return;
  const now = performance.now() / 1000;
  if (now < busyUntil && priority < 2) return;
  if (synth && priority >= 2) synth.cancel();
  const dur = 0.6 + text.split(/\s+/).length * 0.36;
  busyUntil = now + dur;

  // the out-of-sync part
  const lag = 0.35 + S.desync * 1.6 + Math.random() * 0.3;
  const subtitleFirst = Math.random() < 0.35;
  const glitchProb = (glitchConfig.text.enabled && glitchConfig.text.narratorGlitchEnabled)
    ? Math.min(0.85, S.desync * 0.15 * glitchConfig.text.narratorGlitchIntensity)
    : 0;
  const subText = glitchText(S.desync > 0.6 && lastLine ? lastLine : text, glitchProb);
  lastLine = text;

  const speak = () => {
    if (!synth || !enabled) return;
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.pitch = 1.35; u.rate = 1.08; u.volume = settings.muted ? 0 : (settings.volume ?? 1.0) * 0.9;
    synth.speak(u);
  };
  const subtitle = () => enabled && showSub(subText, dur);
  if (subtitleFirst) { subtitle(); setTimeout(speak, lag * 1000); }
  else { speak(); setTimeout(subtitle, lag * 1000); }
}

// ---- hooks ----
let introduced = -1, idleSaid = false;
on('levelStart', ({ index }) => {
  idleSaid = false;
  if (index === introduced) return;
  introduced = index;
  setTimeout(() => {
    // the title screen loads level 1 behind it: don't narrate, and don't let a stale intro play on a later level
    if (S.state === 'menu' || S.levelIdx !== index) { if (introduced === index) introduced = -1; return; }
    say(INTROS[index] || pick(LINES.win), 2);
  }, 600);
});
on('fail', ({ reason }) => say(pick(LINES[reason] || LINES.DESYNCED), 2));
on('win', () => say(pick(LINES.win), 2));
on('snap', () => { if (Math.random() < 0.25) say(pick(LINES.snap), 0); });
on('corrupt', () => say(pick(LINES.corrupt), 1));
on('idle', ({ seconds }) => { if (seconds > 7 && !idleSaid) { idleSaid = true; say(pick(LINES.idle), 1); } });
on('crash', () => say(pick(LINES.crash), 2));
on('crashRecovered', () => say(pick(LINES.crashRecovered), 2));
on('key', ({ code }) => {
  if (code !== 'KeyN') return;
  setNarratorEnabled(!enabled);
});
