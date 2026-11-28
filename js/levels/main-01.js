// Main floating-island showcase level (starter layout before adding 3-stage mechanics).
export default {
  name: 'MAIN // OUT OF SYNC', delay: 3,
  hint: 'Main floating-island showcase. <b>Q</b> snap · <b>R</b> restart · <b>M</b> menu.',
  spawn: [0, 0, -6], face: [0, 1],
  boxes: [
    [-6, 6, -1, 0, -10, 10],
    [-5, 5, -1, 0, 14, 24],
  ],
  props: [
    { asset: 'floor_marking', pos: [0, 0, 7], options: { kind: 'arrow', width: 1.4, depth: 2.2 } },
    { asset: 'neon_sign', pos: [0, 2.2, 23.5], rotY: 180, options: { text: 'MAIN STAGE', width: 3.2, height: 0.8 } },
  ],
  exit: [0, 0, 21],
};
