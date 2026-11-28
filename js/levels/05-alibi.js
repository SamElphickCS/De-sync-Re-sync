// Echo pads: only your echo can press them.
export default {
  name: '05 // ALIBI', delay: 3,
  hint: '<b>Cyan</b> pads only register your <b>echo</b>. The door is open only while your echo stands on one.<br>' +
        'Stand on the pad, then go and wait by the door for your past self.',
  spawn: [0, 0, -8], face: [0, 1],
  boxes: [
    [-6, 6, -1, 0, -12, 20],
    [-6.5, -6, -1, 4, -12.5, 20.5], [6, 6.5, -1, 4, -12.5, 20.5],
    [-6, 6, -1, 4, -12.5, -12], [-6, 6, -1, 4, 20, 20.5],
    [-6, -1, 0, 4, 6, 6.5], [1, 6, 0, 4, 6, 6.5], [-1, 1, 3, 4, 6, 6.5],
  ],
  doors: [{ box: [-1, 1, 0, 3, 6, 6.5], open: 0.4 }],
  echoButtons: [{ pos: [-3, 0, -4], doors: [0] }],
  props: [
    { asset: 'floor_marking', pos: [0, 0, 5.1], options: { kind: 'wait_here', width: 1.6, depth: 1.6 } },
    { asset: 'floor_marking', pos: [-1.5, 0, 0.5], options: { kind: 'arrow', width: 1.2, depth: 2 } },
    { asset: 'neon_sign', pos: [0, 2.6, -11.9], options: { text: 'SECTOR 05', width: 3, height: 0.8 } },
    { asset: 'server_rack', pos: [5.55, 0, -8], rotY: -90, solid: true },
    { asset: 'server_rack', pos: [5.55, 0, -7], rotY: -90, solid: true },
  ],
  exit: [0, 0, 16],
};
