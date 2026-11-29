// Minecraft-style standing signpost: wooden post + plank board with painted text. Purely decorative and
// ignorable (never solid). The board faces -Z by default (toward a player walking +Z); rotate with rotY.
//   createAsset({ title: 'WELCOME', text: 'Line one\nLine two', theme: 'meadow' | 'desert' | 'winter', scale: 1 })
// BOUNDS [2.6, 2.1, 0.3]  PIVOT bottom_center
import * as THREE from 'three';

const BOARD_W = 2.6, BOARD_H = 1.5, POST_H = 1.0;
const CW = 640, CH = 368;              // canvas size, same aspect as the board

const WOOD = { meadow: 0xc8975a, desert: 0xd2a56a, winter: 0xa9825a };
const POST = { meadow: 0x6b4426, desert: 0x7a4f2c, winter: 0x4e3320 };

const woodTexture = (base) => {
  // faint plank grain baked into the sign texture so the board isn't a flat colour
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const g = c.getContext('2d');
  const col = new THREE.Color(base);
  g.fillStyle = `#${col.getHexString()}`; g.fillRect(0, 0, CW, CH);
  for (let y = 0; y < CH; y += 46) {
    g.fillStyle = 'rgba(60,35,10,.16)'; g.fillRect(0, y, CW, 3);
  }
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(60,35,10,${0.04 + Math.random() * 0.06})`;
    g.fillRect(Math.random() * CW, Math.random() * CH, 30 + Math.random() * 120, 2);
  }
  g.strokeStyle = 'rgba(50,28,8,.55)'; g.lineWidth = 8; g.strokeRect(4, 4, CW - 8, CH - 8);
  return { c, g };
};

function wrap(g, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const t = line ? `${line} ${word}` : word;
      if (g.measureText(t).width > maxW && line) { out.push(line); line = word; } else line = t;
    }
    out.push(line);
  }
  return out;
}

function paint(g, title, text) {
  const pad = 30, maxW = CW - pad * 2;
  const ink = '#2b1a0a';
  g.textAlign = 'center'; g.textBaseline = 'top';
  // pick the largest body font that fits under the title
  const titleH = title ? 58 : 0;
  let size = 36, lines = [];
  for (; size >= 18; size -= 2) {
    g.font = `bold ${size}px ui-monospace, Menlo, Consolas, monospace`;
    lines = wrap(g, text, maxW);
    if (lines.length * size * 1.22 <= CH - pad * 2 - titleH) break;
  }
  let y = pad;
  if (title) {
    g.font = 'bold 42px ui-monospace, Menlo, Consolas, monospace';
    g.fillStyle = '#7a1a00'; g.fillText(title, CW / 2, y);
    g.fillStyle = 'rgba(43,26,10,.5)'; g.fillRect(pad + 40, y + 48, maxW - 80, 3);
    y += titleH;
  }
  g.font = `bold ${size}px ui-monospace, Menlo, Consolas, monospace`;
  g.fillStyle = ink;
  for (const l of lines) { g.fillText(l, CW / 2, y); y += size * 1.22; }
}

export function createAsset(options = {}) {
  const theme = WOOD[options.theme] ? options.theme : 'meadow';
  const group = new THREE.Group();
  group.name = 'info_sign';

  const { c, g } = woodTexture(WOOD[theme]);
  paint(g, options.title || '', options.text || '');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const postMat = new THREE.MeshStandardMaterial({ color: POST[theme], roughness: 0.9, flatShading: true });
  const edgeMat = new THREE.MeshStandardMaterial({ color: POST[theme], roughness: 0.85, flatShading: true });
  const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, flatShading: true });

  // two posts holding the board
  for (const sx of [-0.8, 0.8]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, POST_H + 0.4, 0.16), postMat);
    p.position.set(sx, (POST_H + 0.4) / 2, 0.1); p.castShadow = true; group.add(p);
  }
  // board: printed on the -Z face only, plain wood on the other faces
  // box face order is +x -x +y -y +z -z; the board is turned by PI, so its +z slot (index 4) ends up facing -Z
  const board = new THREE.Mesh(new THREE.BoxGeometry(BOARD_W, BOARD_H, 0.12),
    [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, edgeMat]);
  board.position.set(0, POST_H + BOARD_H / 2 - 0.15, 0); board.rotation.y = Math.PI; board.castShadow = true;
  group.add(board);

  if (theme === 'winter') {   // snow cap on top of the board
    const snow = new THREE.Mesh(new THREE.BoxGeometry(BOARD_W + 0.06, 0.12, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xf1f7ff, roughness: 1, flatShading: true }));
    snow.position.set(0, POST_H + BOARD_H - 0.15 + 0.06, 0); group.add(snow);
  }

  group.userData.sign = { title: options.title || '', text: options.text || '', theme };   // read by js/features/signs.js
  const s = options.scale || 0.5; group.scale.setScalar(s);   // small in the world; js/features/signs.js pops it up full-screen
  group.userData.bounds = [BOARD_W * s, (POST_H + BOARD_H) * s, 0.3 * s];
  return group;
}
