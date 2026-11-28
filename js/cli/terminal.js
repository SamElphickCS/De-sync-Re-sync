// Standalone hacker-styled P2 Desync Terminal UI with data-driven autofill payload deck.
import { getPayloads, hexColor } from './commands.js';
import { createHistory, tokenize } from './runner.js';

const MAX_LINES = 200;
const BOOT_BANNER = [
  '┌─[ OOS://BREACH_TERM v2.6 ]─────────────────────────────┐',
  '│ OPERATOR: P2_GHOST  //  LINK: BROADCAST_0x02  //  LIVE │',
  '│ CLICK PAYLOAD TO INJECT  ·  OR TYPE CMD  ·  "help"     │',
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
  let typeTimer = null;
  let pendingFill = null;
  let autoFire = true;
  let pktSeq = 0x4f20;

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
    <section class="cli-deck" aria-label="Payload deck">
      <div class="cli-deck-head">
        <span data-role="deckTitle">──[ PAYLOAD_DECK :: CLICK TO EXEC ]──</span>
        <button type="button" class="cli-toggle on" data-role="autofire">[AUTO-FIRE: ON]</button>
      </div>
      <div class="cli-deck-rows" data-role="deckRows"></div>
    </section>
    <form class="cli-form" autocomplete="off">
      <span class="cli-ps1">root@desync-0x2:~#</span>
      <input class="cli-input" type="text" spellcheck="false" autocomplete="off"
             placeholder="click payload above or type command..." />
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
  const deckTitleEl = container.querySelector('[data-role="deckTitle"]');
  const deckRowsEl = container.querySelector('[data-role="deckRows"]');
  const autoBtn = container.querySelector('[data-role="autofire"]');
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

  function cancelTypeOut(finish = false) {
    if (!typeTimer) return;
    clearInterval(typeTimer);
    typeTimer = null;
    if (finish && pendingFill != null) input.value = pendingFill;
    pendingFill = null;
  }

  function selectArgs(text) {
    const sp = text.indexOf(' ');
    if (sp >= 0 && sp < text.length - 1) input.setSelectionRange(sp + 1, text.length);
    else input.setSelectionRange(text.length, text.length);
  }

  function stagePayload(fill, immediate = false) {
    cancelTypeOut(false);
    input.focus();
    if (immediate || autoFire) {
      input.value = fill;
      submitLine();
      return;
    }
    pendingFill = fill;
    let i = 0;
    input.value = '';
    typeTimer = setInterval(() => {
      i++;
      input.value = fill.slice(0, i);
      if (i >= fill.length) {
        clearInterval(typeTimer);
        typeTimer = null;
        pendingFill = null;
        selectArgs(fill);
      }
    }, 6);
  }

  function renderDeck() {
    const grouped = new Map();
    for (const p of getPayloads(runner.list())) {
      if (!grouped.has(p.group)) grouped.set(p.group, []);
      grouped.get(p.group).push(p);
    }
    deckRowsEl.textContent = '';
    for (const [group, items] of grouped) {
      const row = document.createElement('div');
      row.className = 'cli-deck-group';
      const lbl = document.createElement('span');
      lbl.className = 'cli-deck-label';
      lbl.textContent = `${group}:`;
      row.appendChild(lbl);
      const wrap = document.createElement('div');
      wrap.className = 'cli-chips';
      for (const item of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cli-chip';
        btn.textContent = `[${item.label}]`;
        btn.title = `${item.fill}${item.desc ? ' — ' + item.desc : ''}`;
        if (item.color != null) btn.style.setProperty('--chip-col', hexColor(item.color));
        btn.addEventListener('click', () => stagePayload(item.fill, false));
        btn.addEventListener('dblclick', () => { if (!autoFire) stagePayload(item.fill, true); });
        wrap.appendChild(btn);
      }
      row.appendChild(wrap);
      deckRowsEl.appendChild(row);
    }
  }

  autoBtn.addEventListener('click', () => {
    autoFire = !autoFire;
    autoBtn.textContent = `[AUTO-FIRE: ${autoFire ? 'ON' : 'OFF'}]`;
    autoBtn.classList.toggle('on', autoFire);
    deckTitleEl.textContent = autoFire ? '──[ PAYLOAD_DECK :: CLICK TO EXEC ]──' : '──[ PAYLOAD_DECK :: CLICK TO AUTOFILL ]──';
  });

  function updateState(s) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return;
    setLinked(true);
    container.style.setProperty('--cli-accent', hexColor(s.color ?? 0x00ff66));
    const mode = String(s.mode || 'temporal').replace(INLINE_CTRL_RE, '').slice(0, 24) || 'temporal';
    modeEl.textContent = `MODE: ${mode.toUpperCase()}`;
    const lvlNum = Number(s.levelIdx);
    const lvl = Number.isFinite(lvlNum) ? `LVL ${Math.trunc(lvlNum) + 1}` : 'LVL -';
    const delayNum = Number(s.delay ?? 0);
    metaEl.textContent = `${lvl} · DELAY ${(Number.isFinite(delayNum) ? delayNum : 0).toFixed(1)}s`;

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

  function submitLine() {
    cancelTypeOut(true);
    const line = input.value.trim();
    input.value = '';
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

  form.addEventListener('submit', e => {
    e.preventDefault();
    submitLine();
  });

  input.addEventListener('keydown', e => {
    if (typeTimer) {
      if (e.key === 'Enter') cancelTypeOut(true);
      else if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete') cancelTypeOut(false);
    }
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

  container.addEventListener('click', e => {
    if (!e.target.closest('button') && !window.getSelection()?.toString()) input.focus();
  });

  renderDeck();
  log(BOOT_BANNER, 'banner', true);

  return {
    focus: () => input.focus(),
    log,
    clear,
    updateState,
    destroy() {
      cancelTypeOut(false);
      clearTimeout(ackTimer);
      unsub();
    },
  };
}
