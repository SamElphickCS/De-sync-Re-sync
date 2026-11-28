/**
 * Declarative P2 Console command registry (single source of truth).
 *
 * Add or edit a mechanic by changing ONE plain object entry in COMMANDS:
 *   { name: 'gravity', aliases: ['g'], desc: 'Scale player gravity',
 *     group: 'EXPLOITS', label: 'LOW_GRAV', fill: 'gravity 0.5', color: 0x00ff66,
 *     args: [{ name: 'scale', type: 'number', default: 0.5, min: 0.1, max: 3 }],
 *     run: ([scale], api) => ({ text: `gravity -> ${scale}x`, state: api.setDesync({ gravity: scale }) }) }
 */

export const hexColor = n => '#' + (Number(n || 0) >>> 0).toString(16).padStart(6, '0');
const vec = v => (Array.isArray(v) ? v.map(n => Number(n).toFixed(1)).join(', ') : '0.0, 0.0, 0.0');

export function getPayloads(commands = COMMANDS) {
  const out = [];
  for (const cmd of commands) {
    const group = cmd.group || 'EXPLOITS';
    if (Array.isArray(cmd.presets)) {
      for (const p of cmd.presets) {
        if (p?.fill) out.push({ group, label: p.label || cmd.name.toUpperCase(), fill: p.fill, color: p.color ?? cmd.color, desc: p.desc || cmd.desc });
      }
    } else if (cmd.fill) {
      out.push({ group, label: cmd.label || cmd.name.toUpperCase(), fill: cmd.fill, color: cmd.color, desc: cmd.desc });
    }
  }
  return out;
}

export function formatStatus(s) {
  if (!s) return 'No game state received yet.';
  const mods = [];
  if (s.frozen) mods.push('FROZEN');
  if (s.invincibleLeft > 0) mods.push(`INVINCIBLE(${s.invincibleLeft.toFixed(1)}s)`);
  if (s.extraJumps > 0) mods.push(`OVERLOAD(+${s.extraJumps})`);
  if (s.tickScale !== undefined && s.tickScale !== 1) mods.push(`UNDERCLOCK(${s.tickScale}x)`);
  if (s.gridSize > 0) mods.push(`GRID(${s.gridSize})`);
  if (s.spatialOffset && (s.mode === 'spatial' || s.spatialOffset.some(v => v !== 0))) mods.push(`OFFSET(${vec(s.spatialOffset)})`);
  if (s.mode === 'rubberband') mods.push(`POWER(${s.rubberbandPower})`);
  return [
    `MODE: ${String(s.mode || 'temporal').toUpperCase()} (${hexColor(s.color)}) | LVL ${(s.levelIdx ?? 0) + 1}${s.levelName ? ' ' + s.levelName : ''}`,
    `DELAY: ${Number(s.delay ?? 0).toFixed(2)}s | DESYNC: ${Math.round((s.desync ?? 0) * 100)}%`,
    `POS: (${vec(s.pos)}) | ECHO: (${vec(s.echo)})`,
    `MODS: ${mods.length ? mods.join(', ') : 'none'}`,
  ].join('\n');
}

export const COMMANDS = [
  {
    name: 'help',
    aliases: ['?'],
    local: true,
    desc: 'Show commands or details for one command',
    args: [{ name: 'cmd', type: 'string', optional: true }],
    run: ([cmd], _api, ctx) => ({ text: ctx.help(cmd) }),
  },
  {
    name: 'status',
    group: 'TRIGGERS',
    label: 'SCAN_STATUS',
    fill: 'status',
    color: 0x00ff66,
    desc: 'Display live desync mode, delay, positions and active modifiers',
    args: [],
    run: (_args, api) => {
      const state = api.getDesyncState();
      return { text: formatStatus(state), state };
    },
  },
  {
    name: 'temporal',
    aliases: ['t', 'echo'],
    group: 'EXPLOITS',
    label: 'TIME_LAG',
    fill: 'temporal 2',
    color: 0x00f0ff,
    desc: 'Set temporal ghost delay in seconds',
    args: [{ name: 'delay', type: 'number', default: 2, min: 0, max: 15 }],
    run: ([delay], api) => {
      const state = api.setDesync({ mode: 'temporal', delay });
      return { text: `temporal echo delay -> ${delay}s`, state };
    },
  },
  {
    name: 'spatial',
    aliases: ['sp', 'offset'],
    group: 'EXPLOITS',
    label: 'SHIFT_POS',
    fill: 'spatial 3 0 0',
    color: 0xd946ef,
    desc: 'Set fixed spatial offset for echo',
    args: [
      { name: 'x', type: 'number' },
      { name: 'y', type: 'number', default: 0 },
      { name: 'z', type: 'number', default: 0 },
    ],
    run: ([x, y, z], api) => {
      const state = api.setDesync({ mode: 'spatial', spatialOffset: [x, y, z] });
      return { text: `spatial offset -> (${x}, ${y}, ${z})`, state };
    },
  },
  {
    name: 'rubberband',
    aliases: ['rb', 'launch'],
    group: 'EXPLOITS',
    label: 'RUBBER_BAND',
    fill: 'rubberband 14',
    color: 0xff7a00,
    desc: 'Switch to rubberband launch mode with given power',
    args: [{ name: 'power', type: 'number', default: 14, min: 1, max: 60 }],
    run: ([power], api) => {
      const state = api.setDesync({ mode: 'rubberband', rubberbandPower: power });
      return { text: `rubberband mode -> power ${power}`, state };
    },
  },
  {
    name: 'freeze',
    aliases: ['fr', 'record'],
    group: 'EXPLOITS',
    label: 'FREEZE_REC',
    fill: 'freeze',
    color: 0xffe600,
    desc: 'Toggle fixed-record freeze on ghost',
    args: [],
    run: (_args, api) => {
      const cur = api.getDesyncState();
      const frozen = !cur.frozen;
      const patch = { frozen };
      if (frozen) patch.mode = 'freeze';
      else if (cur.mode === 'freeze') patch.mode = 'temporal';
      const state = api.setDesync(patch);
      return { text: `ghost freeze -> ${frozen ? 'ON' : 'OFF'}`, state };
    },
  },
  {
    name: 'invincible',
    aliases: ['inv', 'lag'],
    group: 'EXPLOITS',
    label: 'HITBOX_LAG',
    fill: 'invincible 2',
    color: 0x4ade80,
    desc: 'Grant brief hitbox lag invincibility in seconds',
    args: [{ name: 'sec', type: 'number', default: 2, min: 0, max: 30 }],
    run: ([sec], api) => {
      const cur = api.getDesyncState();
      const patch = { invincibleSec: sec };
      if (sec > 0) patch.mode = 'invincible';
      else if (cur.mode === 'invincible') patch.mode = 'temporal';
      const state = api.setDesync(patch);
      return { text: sec > 0 ? `hitbox lag invincibility -> ${sec}s` : 'hitbox lag invincibility -> OFF', state };
    },
  },
  {
    name: 'overload',
    aliases: ['dj', 'doublejump'],
    group: 'EXPLOITS',
    label: 'OVERLOAD_DJ',
    fill: 'overload 1',
    color: 0xa3e635,
    desc: 'Grant extra air jumps (double/multi jump)',
    args: [{ name: 'jumps', type: 'int', default: 1, min: 0, max: 10 }],
    run: ([jumps], api) => {
      const cur = api.getDesyncState();
      const patch = { extraJumps: jumps };
      if (jumps > 0) patch.mode = 'overload';
      else if (cur.mode === 'overload') patch.mode = 'temporal';
      const state = api.setDesync(patch);
      return { text: `overload air jumps -> +${jumps}`, state };
    },
  },
  {
    name: 'underclock',
    aliases: ['tick', 'slow'],
    group: 'EXPLOITS',
    label: 'UNDERCLOCK',
    fill: 'underclock 0.35',
    color: 0x60a5fa,
    desc: 'Scale physics tick rate (0.1 - 2.0)',
    args: [{ name: 'scale', type: 'number', default: 0.35, min: 0.1, max: 2 }],
    run: ([scale], api) => {
      const cur = api.getDesyncState();
      const patch = { tickScale: scale };
      if (scale !== 1) patch.mode = 'underclock';
      else if (cur.mode === 'underclock') patch.mode = 'temporal';
      const state = api.setDesync(patch);
      return { text: `underclock tick scale -> ${scale}x`, state };
    },
  },
  {
    name: 'grid',
    aliases: ['snapgrid'],
    group: 'EXPLOITS',
    label: 'GRID_SNAP',
    fill: 'grid 2',
    color: 0xf472b6,
    desc: 'Snap echo to grid increments (0 disables)',
    args: [{ name: 'size', type: 'number', default: 2, min: 0, max: 20 }],
    run: ([size], api) => {
      const cur = api.getDesyncState();
      const patch = { gridSize: size };
      if (size > 0) patch.mode = 'grid';
      else if (cur.mode === 'grid') patch.mode = 'temporal';
      const state = api.setDesync(patch);
      return { text: size > 0 ? `grid snap -> ${size}` : 'grid snap -> OFF', state };
    },
  },
  {
    name: 'snap',
    aliases: ['tp'],
    group: 'TRIGGERS',
    presets: [
      { label: 'FORCE_SNAP', fill: 'snap', color: 0x00ff66, desc: 'Force P1 snap to echo' },
      { label: 'RUBBER_LAUNCH', fill: 'snap rb', color: 0xff7a00, desc: 'Launch P1 toward echo with rubberband physics' },
    ],
    desc: "Trigger snap to ghost (pass 'rb' for rubberband launch)",
    args: [{ name: 'mode', type: 'string', optional: true }],
    run: ([mode], api) => {
      const m = mode?.toLowerCase();
      if (m && m !== 'rb' && m !== 'rubberband') {
        return { ok: false, error: "Invalid snap option. Use 'snap' or 'snap rb'." };
      }
      const rb = Boolean(m);
      api.triggerSnap(rb ? { rubberband: true } : undefined);
      const state = api.getDesyncState();
      return { text: rb || state.mode === 'rubberband' ? 'rubberband launch triggered' : 'snap triggered', state };
    },
  },
  {
    name: 'reset',
    aliases: ['sync'],
    group: 'TRIGGERS',
    label: 'RESYNC',
    fill: 'reset',
    color: 0x00f0ff,
    desc: 'Restore normal temporal sync and clear overrides',
    args: [],
    run: (_args, api) => {
      const state = api.resetDesync();
      return { text: 'desync reset -> temporal sync restored', state };
    },
  },
  {
    name: 'clear',
    aliases: ['cls'],
    local: true,
    desc: 'Clear terminal output log',
    args: [],
    run: () => ({ clear: true, text: '' }),
  },
];
