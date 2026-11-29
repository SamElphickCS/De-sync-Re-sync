// Command parser, arg coercion/validation, help generator, autocomplete, history, dispatch.
import { COMMANDS, isAbilityUnlocked } from './commands.js';

export function tokenize(line) {
  const tokens = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(String(line || '')))) tokens.push(m[1] ?? m[2] ?? m[3]);
  return tokens;
}

function formatUsage(cmd) {
  const parts = [cmd.name];
  for (const a of cmd.args || []) {
    if (a.default !== undefined) parts.push(`[${a.name}=${a.default}]`);
    else if (a.optional) parts.push(`[${a.name}]`);
    else parts.push(`<${a.name}>`);
  }
  return parts.join(' ');
}

function coerceArg(raw, spec) {
  if (raw === undefined) {
    if (spec.default !== undefined) return { ok: true, value: spec.default };
    if (spec.optional) return { ok: true, value: undefined };
    return { ok: false, error: `Missing required argument <${spec.name}>` };
  }
  const type = spec.type || 'string';
  if (type === 'string') return { ok: true, value: raw };
  if (type === 'boolean') {
    const low = raw.toLowerCase();
    if (['true', '1', 'on', 'yes'].includes(low)) return { ok: true, value: true };
    if (['false', '0', 'off', 'no'].includes(low)) return { ok: true, value: false };
    return { ok: false, error: `Argument <${spec.name}> must be a boolean (got "${raw}")` };
  }
  if (type === 'number' || type === 'int') {
    const n = Number(raw);
    if (!Number.isFinite(n) || raw.trim() === '') {
      return { ok: false, error: `Argument <${spec.name}> must be a number (got "${raw}")` };
    }
    if (type === 'int' && !Number.isInteger(n)) {
      return { ok: false, error: `Argument <${spec.name}> must be an integer (got "${raw}")` };
    }
    if (spec.min !== undefined && n < spec.min) {
      return { ok: false, error: `Argument <${spec.name}> must be >= ${spec.min} (got ${n})` };
    }
    if (spec.max !== undefined && n > spec.max) {
      return { ok: false, error: `Argument <${spec.name}> must be <= ${spec.max} (got ${n})` };
    }
    return { ok: true, value: n };
  }
  return { ok: false, error: `Unknown argument type "${type}"` };
}

export function createHistory(max = 50) {
  const items = [];
  let cursor = 0;
  let draft = '';
  return {
    push(line) {
      const s = String(line || '').trim();
      if (!s) return;
      if (items[items.length - 1] !== s) items.push(s);
      if (items.length > max) items.shift();
      cursor = items.length;
      draft = '';
    },
    prev(current = '') {
      if (!items.length) return current;
      if (cursor === items.length) draft = current;
      if (cursor > 0) cursor--;
      return items[cursor];
    },
    next(current = '') {
      if (!items.length) return current;
      if (cursor < items.length) cursor++;
      return cursor === items.length ? draft : items[cursor];
    },
    all: () => items.slice(),
  };
}

export function createRunner(initialCommands = COMMANDS) {
  const defs = new Map();
  const byAlias = new Map();

  function rebuildAliases() {
    byAlias.clear();
    for (const def of defs.values()) {
      for (const a of def.aliases || []) {
        const key = a.toLowerCase();
        if (!defs.has(key)) byAlias.set(key, def);
      }
    }
  }

  function register(def) {
    if (!def || !def.name || typeof def.run !== 'function') {
      throw new Error('Command definition requires { name, run }');
    }
    defs.set(def.name.toLowerCase(), def);
    rebuildAliases();
    return def;
  }

  for (const c of initialCommands) register(c);

  const resolve = name => {
    const key = String(name || '').toLowerCase();
    return defs.get(key) || byAlias.get(key) || null;
  };

  function help(name) {
    if (name) {
      const cmd = resolve(name);
      if (!cmd) return `Unknown command "${name}". Type "help" for a list of commands.`;
      const lines = [`Usage: ${formatUsage(cmd)}`, `  ${cmd.desc || ''}`];
      if (cmd.aliases?.length) lines.push(`  Aliases: ${cmd.aliases.join(', ')}`);
      for (const a of cmd.args || []) {
        const bounds = [a.min !== undefined ? `min=${a.min}` : '', a.max !== undefined ? `max=${a.max}` : '']
          .filter(Boolean).join(', ');
        const def = a.default !== undefined ? ` default=${a.default}` : a.optional ? ' optional' : ' required';
        lines.push(`  Arg ${a.name}: ${a.type || 'string'}${def}${bounds ? ` (${bounds})` : ''}`);
      }
      return lines.join('\n');
    }
    const rows = [...defs.values()].map(c => [formatUsage(c), c.desc || '']);
    const pad = Math.max(...rows.map(r => r[0].length), 8) + 2;
    return [
      'P2 DESYNC COMMANDS (type "help <cmd>" for details):',
      ...rows.map(([u, d]) => `  ${u.padEnd(pad)}${d}`),
    ].join('\n');
  }

  function complete(input) {
    const raw = String(input || '');
    const trimmed = raw.trimStart();
    if (!trimmed || /\s/.test(trimmed)) return { completed: raw, matches: [] };
    const low = trimmed.toLowerCase();
    const primary = [...defs.keys()].filter(k => k.startsWith(low)).sort();
    const matches = primary.length
      ? primary
      : [...byAlias.keys()].filter(k => k.startsWith(low)).sort();
    if (!matches.length) return { completed: raw, matches: [] };
    if (matches.length === 1) return { completed: matches[0] + ' ', matches };
    // Longest common prefix across matches
    let prefix = matches[0];
    for (const m of matches.slice(1)) {
      while (!m.startsWith(prefix)) prefix = prefix.slice(0, -1);
    }
    return { completed: prefix || raw, matches };
  }

  function execute(line, api = {}) {
    const tokens = tokenize(line);
    if (!tokens.length) return { ok: true, text: '' };
    const [head, ...rawArgs] = tokens;
    const cmd = resolve(head);
    if (!cmd) return { ok: false, error: `Unknown command "${head}". Type "help".` };

    if (cmd.disabled) {
      const st = typeof api.getDesyncState === 'function' ? api.getDesyncState() : undefined;
      return {
        ok: false,
        error: `ACCESS_DENIED :: ${cmd.label || cmd.name.toUpperCase()} DISABLED`,
        state: st,
      };
    }

    if (cmd.unlockIdx != null && typeof api.getDesyncState === 'function') {
      const st = api.getDesyncState();
      if (!isAbilityUnlocked(cmd, st)) {
        return {
          ok: false,
          error: `ACCESS_DENIED :: ${cmd.label || cmd.name.toUpperCase()} LOCKED (UNLOCKS LVL ${cmd.unlockIdx + 1})`,
          state: st,
        };
      }
    }

    const specs = cmd.args || [];
    if (rawArgs.length > specs.length) {
      return { ok: false, error: `Too many arguments. Usage: ${formatUsage(cmd)}` };
    }

    const parsed = [];
    for (let i = 0; i < specs.length; i++) {
      const res = coerceArg(rawArgs[i], specs[i]);
      if (!res.ok) return { ok: false, error: `${res.error}. Usage: ${formatUsage(cmd)}` };
      parsed.push(res.value);
    }

    try {
      const out = cmd.run(parsed, api, { help, resolve, list: () => [...defs.values()] }) || {};
      if (out.ok === false) return { ok: false, error: out.error || 'Command failed' };
      return { ok: true, text: out.text ?? '', state: out.state, clear: Boolean(out.clear) };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  }

  return { register, resolve, list: () => [...defs.values()], help, complete, execute, createHistory };
}
