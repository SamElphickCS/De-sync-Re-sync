// Level list. To add a level: copy an existing file in this folder, edit it, and add it below.
//
// Level format (box = [x0, x1, y0, y1, z0, z1], y is up, floors have their top at y1):
//   name, hint (HTML), delay (seconds the echo trails you), spawn [x,y,z], face [dx,dz]
//   boxes:       static geometry
//   doors:       { box, open }              open = seconds it stays open after its button releases
//   buttons:     { pos: [x, floorY, z], doors: [door indices] }   pressed by YOU (yellow)
//   echoButtons: { pos, doors }                                    pressed only by your ECHO (cyan)
//   lasers:      { box, period, onTime, phase }   kill you, corrupt your echo. period must NOT divide delay
//   spikes:      [box]                            kill you
//   phase:       { box, floorY }                  solid only while your echo is in its shadow
//   exit:        [x, y, z]
//   crash:       { trigger: box, fakeExit: [x,y,z], removes: [box indices] }   fake crash (js/features/crash.js)
//   boxes may have a 7th element, the surface: 'grate' | 'hazard' | 'circuit' | 'firewall' (default if omitted)
//   props:       [{ asset, pos: [x,y,z], rotY: degrees, options: {...}, solid: bool }]   decoration
//                assets: floor_marking {kind: 'arrow'|'wait_here'|'caution', width, depth},
//                neon_sign {text, color: 'cyan'|'mint', width, height} (readable from +Z),
//                pipe_run {depth = length} (runs along Z), server_rack (front +Z; solid: true for collision)
//   exitSign:    false to hide the automatic EXIT sign above the exit
import l01 from './01-echo.js';
import l02 from './02-fall-forward.js';
import l03 from './03-upstairs.js';
import l04 from './04-leap-of-faith.js';
import l05 from './05-alibi.js';
import l06 from './06-crossfire.js';
import l07 from './07-shadow-bridge.js';
import l08 from './08-slingshot.js';
import l09 from './09-sync-fault.js';
import main01 from './main-01.js';
import main02 from './main-02.js';
import main03 from './main-03.js';
import main04 from './main-04.js';

export const TEST_LEVELS = [l01, l02, l03, l04, l05, l06, l07, l08, l09];
export const MAIN_LEVELS = [main01, main02, main03, main04];
export const LEVEL_PACKS = { main: MAIN_LEVELS, test: TEST_LEVELS };
export const LEVELS = TEST_LEVELS;
