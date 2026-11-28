// Tiny event bus so features (narrator, replays, taunts...) can react to gameplay without
// the core modules knowing about them.
//
// Events emitted by the core:
//   'levelStart' {index, level}       'win' {index}         'fail' {reason}
//   'snap' {dist}                     'button' {echo:bool}  'doorOpen' / 'doorClose'
//   'corrupt'                          'idle' {seconds}      (player standing still)
//   'step'  (every physics step)       'key' {code}          'crash' / 'crashRecovered'
//   'levelUnload' (old level about to be removed; js/art.js disposes level-scoped art assets)
const handlers = {};
export function on(name, fn) { (handlers[name] ||= []).push(fn); }
export function emit(name, data = {}) { for (const fn of handlers[name] || []) { try { fn(data); } catch (e) { console.error(e); } } }
