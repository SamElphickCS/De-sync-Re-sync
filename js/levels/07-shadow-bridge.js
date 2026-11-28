// Phase bridge: solid only while your echo stands in its shadow (directly below it).
export default {
  name: '07 // SHADOW BRIDGE', delay: 5,
  hint: 'The <b>phase bridge</b> is only solid while your echo is in its shadow (directly below it).<br>' +
        'Walk under it, climb the steps back up, and cross while your past self is still down there.',
  spawn: [0, 0, -6], face: [0, 1],
  boxes: [
    [-5, 5, -4, 0, -10, 0],
    [-5, 5, -5, -3, 0, 12],
    [-5, 5, -4, 0, 12, 22],
    [2.5, 5, -3, -2, 4, 6, 'grate'], [2.5, 5, -3, -1, 2, 4, 'grate'], [2.5, 5, -3, 0, 0, 2, 'grate'],
    [-5.5, -5, -5, 3, -10.5, 22.5], [5, 5.5, -5, 3, -10.5, 22.5],
    [-5, 5, -1, 3, -10.5, -10], [-5, 5, -1, 3, 22, 22.5],
  ],
  phase: [{ box: [-1.5, 1.5, -0.3, 0, 0, 12], floorY: -3 }],
  props: [
    { asset: 'neon_sign', pos: [0, 1.5, -9.9], options: { text: 'SECTOR 07', width: 3, height: 0.8 } },
    { asset: 'pipe_run', pos: [-4.6, -0.6, 6], options: { depth: 12 } },
    { asset: 'floor_marking', pos: [0, -3, 9], options: { kind: 'arrow', width: 1.2, depth: 2 } },
  ],
  exit: [0, 0, 18],
};
