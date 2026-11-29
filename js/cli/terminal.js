// Standalone hacker-styled P2 Desync Terminal UI with level-gated hotkey matrix.
import { getPayloads, hexColor, isAbilityUnlocked } from './commands.js';
import { createHistory, tokenize } from './runner.js';

const MAX_LINES = 200;
const BOOT_BANNER = [
  '┌─[ OOS://BREACH_TERM v2.6 ]─────────────────────────────┐',
  '│ OPERATOR: P2_SERVER  //  LINK: BROADCAST_0x02  // LIVE │',
  '│ HOTKEYS: [1-4] EXEC EXPLOIT  ·  [0] RESYNC  ·  "help"  │',
  '└────────────────────────────────────────────────────────┘',
].join('\n');

const vec = v => (Array.isArray(v) ? v.slice(0, 3).map(n => (Number.isFinite(Number(n)) ? Number(n) : 0).toFixed(1)).join(',') : '0.0,0.0,0.0');
const LOG_CTRL_RE = /[\x00-\x09\x0b-\x1f\x7f]/g;
const INLINE_CTRL_RE = /[\x00-\x1f\x7f]/g;

function asciiBar(ratio, width = 10) {
  const n = Math.max(0, Math.min(width, Math.round(ratio * width)));
  return `[${'█'.repeat(n)}${'░'.repeat(width - n)}] ${Math.round(ratio * 100)}%`;
}

export function createTerminal(container, { bus, runner } = {}) {
  const clientId = 't-' + Math.random().toString(36).slice(2, 8);
  const history = createHistory();
  let ackTimer = null;
  let pktSeq = 0x4f20;
  let lastState = { levelIdx: 0 };
  let linkedOnce = false;
  const prevUnlocked = new Set();
  const slotMap = new Map();
  const slotByKey = new Map();

  const nextTag = () => `[0x${(pktSeq++).toString(16).toUpperCase().padStart(4, '0')}]`;

  container.classList.add('cli-term');
  container.innerHTML = `
    <div class="cli-head">
      <span class="cli-title">OOS://BREACH_TERM v2.6 // TARGET: P1_CLIENT</span>
      <span class="cli-link"><span class="cli-dot"></span><span data-role="linkText">SCANNING_P1...</span></span>
    </div>
    <div class="cli-telemetry">
      <div class="cli-row">
        <span class="cli-badge" data-role="mode">TEMPORAL</span>
        <span class="cli-meta" data-role="meta">LVL - · DELAY --</span>
        <span class="cli-bar" data-role="desync">DESYNC [░░░░░░░░░░] 0%</span>
      </div>
      <div class="cli-row cli-coords-row">
        <span class="cli-coords" data-role="coords">P1 (0.0,0.0,0.0) :: ECHO (0.0,0.0,0.0)</span>
        <span class="cli-mods" data-role="mods"></span>
      </div>
    </div>
    <div class="cli-log" role="log" aria-live="polite"></div>
    <section class="cli-deck" aria-label="Server exploit bus">
      <div class="cli-deck-head">
        <span>──[ SERVER_EXPLOIT_BUS :: PRESS [1-4] OR CLICK ]──</span>
        <button type="button" class="cli-resync" data-role="resync" title="Restore temporal sync [0]">[0] RESYNC</button>
      </div>
      <div class="cli-hotkey-grid" data-role="deckRows"></div>
    </section>
    <form class="cli-form" autocomplete="off">
      <span class="cli-ps1">root@desync-0x2:~#</span>
      <input class="cli-input" type="text" spellcheck="false" autocomplete="off"
             placeholder="press [1-4] / [0] or type command..." />
      <button type="submit" class="cli-exec">[EXEC ↵]</button>
    </form>
  `;

  const linkEl = container.querySelector('.cli-link');
  const linkTextEl = container.querySelector('[data-role="linkText"]');
  const modeEl = container.querySelector('[data-role="mode"]');
  const metaEl = container.querySelector('[data-role="meta"]');
  const desyncEl = container.querySelector('[data-role="desync"]');
  const coordsEl = container.querySelector('[data-role="coords"]');
  const modsEl = container.querySelector('[data-role="mods"]');
  const logEl = container.querySelector('.cli-log');
  const deckRowsEl = container.querySelector('[data-role="deckRows"]');
  const resyncBtn = container.querySelector('[data-role="resync"]');
  const form = container.querySelector('.cli-form');
  const input = container.querySelector('.cli-input');

  function setLinked(v) {
    linkTextEl.textContent = v ? 'LINK_LOCKED' : 'SCANNING_P1...';
    linkEl.classList.toggle('on', v);
  }

  function flash() {
    container.classList.remove('cli-flash');
    void container.offsetWidth;
    container.classList.add('cli-flash');
  }

  function log(text, kind = 'info', raw = false) {
    const clean = String(text ?? '').replace(LOG_CTRL_RE, '').slice(0, 1000);
    if (!clean) return;
    const pre = document.createElement('pre');
    pre.className = `cli-line cli-${kind}`;
    const prefix = raw ? '' : kind === 'cmd' ? `${nextTag()} >> ` : kind === 'ok' ? `${nextTag()} [OK] ` : kind === 'err' ? `${nextTag()} [ERR] ` : `${nextTag()} `;
    pre.textContent = prefix + clean;
    logEl.appendChild(pre);
    while (logEl.childNodes.length > MAX_LINES) logEl.removeChild(logEl.firstChild);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function clear() { logEl.textContent = ''; }

  function pulseSlot(btn, cls) {
    btn.classList.remove(cls);
    void btn.offsetWidth;
    btn.classList.add(cls);
    setTimeout(() => btn.classList.remove(cls), 220);
  }

  function getSlotStatus(item, s) {
    if (item.disabled) {
      return { active: false, text: 'DISABLED' };
    }
    if (s?.playerMode === 'single') {
      return { active: false, text: '1P MODE · STANDBY' };
    }
    if (!isAbilityUnlocked(item, s)) {
      return { active: false, text: `LOCKED · LVL ${item.unlockIdx + 1}` };
    }
    if (item.name === 'temporal' && (s.temporalActive || s.frozen)) {
      return { active: true, text: 'GHOST_LIVE · [1] SNAP' };
    }
    if (item.name === 'spatial' && s.spatialStage === 1) {
      return { active: true, text: `PINNED ${Number(s.spatialLeft || 0).toFixed(1)}s · [2] LAUNCH` };
    }
    if (item.name === 'spatial' && Number(s.spatialCooldownLeft) > 0) {
      return { active: false, text: `COOLDOWN ${Number(s.spatialCooldownLeft).toFixed(1)}s` };
    }
    if (item.name === 'underclock' && s.underclockThinWall) {
      return { active: true, text: '12HZ_PHASE · [3] OFF' };
    }
    if (item.name === 'invincible' && Number(s.invincibleLeft) > 0) {
      return { active: true, text: `I-FRAMES ${Number(s.invincibleLeft).toFixed(1)}s · [4] OFF` };
    }
    return { active: false, text: 'READY' };
  }

  function syncSlots(s, announce = false) {
    for (const { item, btn, statusEl } of slotMap.values()) {
      const unlocked = isAbilityUnlocked(item, s);
      const cooling = item.name === 'spatial' && Number(s.spatialCooldownLeft) > 0;
      const blocked = !unlocked || cooling || s?.playerMode === 'single';
      btn.disabled = blocked;
      btn.classList.toggle('locked', blocked);
      btn.setAttribute('aria-disabled', String(blocked));
      const { active, text } = getSlotStatus(item, s);
      btn.classList.toggle('active', active);
      statusEl.textContent = text;
      if (unlocked) {
        if (announce && !prevUnlocked.has(item.name)) {
          log(`CLEARANCE_UPGRADED :: UNLOCKED [${item.key}] ${item.label} (${item.code || '0x00'})`, 'ok');
        }
        prevUnlocked.add(item.name);
      } else {
        prevUnlocked.delete(item.name);
      }
    }
  }

  function triggerSlot(item) {
    const entry = slotMap.get(item.name);
    if (item.disabled) {
      if (entry) pulseSlot(entry.btn, 'denied');
      log(`ACCESS_DENIED :: [${item.key}] ${item.label} DISABLED`, 'err');
      return;
    }
    if (!isAbilityUnlocked(item, lastState)) {
      if (entry) pulseSlot(entry.btn, 'denied');
      log(`ACCESS_DENIED :: [${item.key}] ${item.label} LOCKED (UNLOCKS LVL ${item.unlockIdx + 1})`, 'err');
      return;
    }
    if (entry) pulseSlot(entry.btn, 'firing');
    flash();
    submitCommand(item.fill);
  }

  function renderDeck() {
    slotMap.clear();
    slotByKey.clear();
    deckRowsEl.textContent = '';
    for (const item of getPayloads(runner.list()).filter(p => p.group === 'ABILITIES')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cli-slot';
      btn.title = `[${item.key}] ${item.fill}${item.desc ? ' — ' + item.desc : ''}`;
      if (item.color != null) btn.style.setProperty('--chip-col', hexColor(item.color));

      const top = document.createElement('span');
      top.className = 'cli-slot-top';
      const keyEl = document.createElement('span');
      keyEl.className = 'cli-key';
      keyEl.textContent = `[${item.key}]`;
      const codeEl = document.createElement('span');
      codeEl.className = 'cli-code';
      codeEl.textContent = item.code || '';
      const statusEl = document.createElement('span');
      statusEl.className = 'cli-status';
      statusEl.dataset.role = 'status';
      statusEl.textContent = 'READY';
      top.append(keyEl, codeEl, statusEl);

      const nameEl = document.createElement('span');
      nameEl.className = 'cli-slot-name';
      nameEl.textContent = item.label;

      const descEl = document.createElement('span');
      descEl.className = 'cli-slot-desc';
      descEl.textContent = item.desc || '';

      btn.append(top, nameEl, descEl);
      btn.addEventListener('click', () => triggerSlot(item));
      deckRowsEl.appendChild(btn);

      slotMap.set(item.name, { item, btn, statusEl });
      if (item.key) slotByKey.set(String(item.key), item);
    }
  }

  resyncBtn.addEventListener('click', () => {
    flash();
    submitCommand('reset');
  });

  function updateState(s) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return;
    lastState = s;
    setLinked(true);
    container.style.setProperty('--cli-accent', hexColor(s.color ?? 0x00ff66));
    const mode = String(s.mode || 'temporal').replace(INLINE_CTRL_RE, '').slice(0, 24) || 'temporal';
    modeEl.textContent = `MODE: ${mode.toUpperCase()}`;
    const lvlNum = Number(s.levelIdx);
    const lvl = Number.isFinite(lvlNum) ? `LVL ${Math.trunc(lvlNum) + 1}` : 'LVL -';
    const delayNum = Number(s.delay ?? 0);
    const modeTag = s.playerMode === 'two' ? '2P · ' : s.playerMode === 'single' ? '1P · ' : '';
    metaEl.textContent = `${modeTag}${lvl} · DELAY ${(Number.isFinite(delayNum) ? delayNum : 0).toFixed(1)}s`;

    const rawDesync = Number(s.desync ?? 0);
    const d = Math.max(0, Math.min(1, Number.isFinite(rawDesync) ? rawDesync : 0));
    desyncEl.textContent = `DESYNC ${asciiBar(d)}`;
    desyncEl.classList.toggle('danger', d >= 0.7);
    coordsEl.textContent = `P1 (${vec(s.pos)}) :: ECHO (${vec(s.echo)})`;

    const pills = [];
    if (s.frozen) pills.push('FROZEN');
    const inv = Number(s.invincibleLeft);
    if (Number.isFinite(inv) && inv > 0) pills.push(`INV ${inv.toFixed(1)}s`);
    const ej = Number(s.extraJumps);
    if (Number.isFinite(ej) && ej > 0) pills.push(`DJ+${Math.trunc(ej)}`);
    const ts = Number(s.tickScale);
    if (s.tickScale !== undefined && Number.isFinite(ts) && ts !== 1) pills.push(`TICK ${ts}x`);
    const gs = Number(s.gridSize);
    if (Number.isFinite(gs) && gs > 0) pills.push(`GRID ${gs}`);
    const off = Array.isArray(s.spatialOffset) ? s.spatialOffset : null;
    if (off && (mode === 'spatial' || off.some(v => Number(v) !== 0))) {
      pills.push(`OFF ${vec(off)}`);
    }
    const rb = Number(s.rubberbandPower ?? 0);
    if (mode === 'rubberband') pills.push(`RB ${Number.isFinite(rb) ? rb : 0}`);
    modsEl.textContent = pills.join(' · ');

    syncSlots(s, linkedOnce);
    linkedOnce = true;
  }

  const unsub = bus.onMessage(msg => {
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return;
    if (msg.state) updateState(msg.state);
    if (msg.type === 'result' && msg.from === clientId) {
      clearTimeout(ackTimer);
      if (msg.clear) clear();
      else if (msg.ok) log(String(msg.text ?? ''), 'ok');
      else log(String(msg.error || 'Command failed'), 'err');
    }
  });

  function submitCommand(rawLine) {
    const line = String(rawLine || '').trim();
    if (!line) return;
    flash();
    history.push(line);
    log(line, 'cmd');

    const [head] = tokenize(line);
    const cmd = runner.resolve(head);
    if (cmd?.local) {
      const res = runner.execute(line, {});
      if (res.clear) clear();
      else if (res.ok) log(res.text, 'info');
      else log(res.error, 'err');
      return;
    }

    clearTimeout(ackTimer);
    ackTimer = setTimeout(() => {
      setLinked(false);
      log('NO_CARRIER :: P1 unreachable. Check index-3d.html and connection.', 'err');
    }, 2500);
    bus.send({ type: 'cmd', from: clientId, line });
  }

  function submitLine() {
    const line = input.value.trim();
    input.value = '';
    submitCommand(line);
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    submitLine();
  });

  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      input.value = history.prev(input.value);
      input.setSelectionRange(input.value.length, input.value.length);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      input.value = history.next(input.value);
      input.setSelectionRange(input.value.length, input.value.length);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const { completed, matches } = runner.complete(input.value);
      input.value = completed;
      if (matches.length > 1) log(matches.join('  '), 'info');
    }
  });

  const onKeyDown = e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.activeElement === input && input.value !== '') return;
    if (e.key === '0') {
      e.preventDefault();
      flash();
      submitCommand('reset');
      return;
    }
    const item = slotByKey.get(e.key);
    if (item) {
      e.preventDefault();
      triggerSlot(item);
    }
  };
  window.addEventListener('keydown', onKeyDown);

  container.addEventListener('click', e => {
    if (!e.target.closest('button') && !window.getSelection()?.toString()) input.focus();
  });

  renderDeck();
  syncSlots(lastState);
  log(BOOT_BANNER, 'banner', true);

  return {
    focus: () => input.focus(),
    log,
    clear,
    updateState,
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      clearTimeout(ackTimer);
      unsub();
    },
  };
}
