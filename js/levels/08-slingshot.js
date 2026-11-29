// Snap keeps momentum: jump + snap while the echo is mid-jump to launch from mid-air.
export default {
  name: '08 // SPATIAL DESYNC', delay: 2,
  hint: 'Snapping keeps your <b>momentum</b>. Jump next to the ledge, and when your echo replays that jump,<br>' +
        '<b>SPACE + Q together</b> near the top of its arc to launch from mid-air.',
  spawn: [0, 0, -4], face: [0, 1],
  boxes: [
    [-6, 6, -1, 0, -8, 20],
    [-6, 6, 0, 2, 6, 20],
    [-6.5, -6, -1, 5, -8.5, 20.5], [6, 6.5, -1, 5, -8.5, 20.5],
    [-6, 6, -1, 5, -8.5, -8], [-6, 6, -1, 5, 20, 20.5],
  ],
  props: [
    { asset: 'floor_marking', pos: [0, 0, 4], options: { kind: 'arrow', width: 1.2, depth: 2 } },
    { asset: 'neon_sign', pos: [0, 1, 5.95], rotY: 180, options: { text: 'SPATIAL DESYNC', width: 3, height: 0.6 } },
    { asset: 'server_rack', pos: [-5.55, 2, 12], rotY: 90, solid: true },
    { asset: 'server_rack', pos: [5.55, 2, 12], rotY: -90, solid: true },
  ],
  exit: [0, 2, 15],
};
