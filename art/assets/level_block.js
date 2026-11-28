import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [2, 2, 2]; // PIVOT: bottom_center

let cachedTextures = null;

function makeDataTex(data, size) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function getCachedTextures() {
  if (cachedTextures) return cachedTextures;

  const size = 128;
  const topCol = new Uint8Array(size * size * 4);
  const topEm = new Uint8Array(size * size * 4);
  const wallCol = new Uint8Array(size * size * 4);
  const wallEm = new Uint8Array(size * size * 4);

  const setPx = (arr, idx, r, g, b) => {
    arr[idx] = r;
    arr[idx + 1] = g;
    arr[idx + 2] = b;
    arr[idx + 3] = 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;

      // --- TOP FACE (2m x 2m walkable floor grid) ---
      const qx = x < 64 ? 0 : 1;
      const qy = y < 64 ? 0 : 1;
      const checker = (qx ^ qy) === 1;
      let tr = checker ? 19 : 14;
      let tg = checker ? 26 : 20;
      let tb = checker ? 39 : 30;
      let ter = 0;
      let teg = 0;
      let teb = 0;

      const onMajor = x < 2 || x >= 126 || y < 2 || y >= 126;
      const onMinor = Math.abs(x - 64) <= 1 || Math.abs(y - 64) <= 1;
      const inCornerDot = (x < 6 || x >= 122) && (y < 6 || y >= 122);

      if (onMajor) {
        tr = 28; tg = 57; tb = 72;
        ter = 0; teg = 120; teb = 135;
      } else if (onMinor) {
        tr = 21; tg = 37; tb = 50;
        ter = 0; teg = 42; teb = 52;
      }
      if (inCornerDot) {
        tr = 40; tg = 88; tb = 104;
        ter = 0; teg = 190; teb = 210;
      }
      setPx(topCol, idx, tr, tg, tb);
      setPx(topEm, idx, ter, teg, teb);

      // --- WALL FACE (segmented cyber architectural slabs) ---
      const halfX = x < 64 ? 0 : 1;
      const bandY = y < 48 ? 0 : (y < 60 ? 1 : (y < 116 ? 2 : 3));
      let wr = 14;
      let wg = 18;
      let wb = 27;
      let wer = 0;
      let weg = 0;
      let web = 0;

      if (bandY === 1) {
        // Recessed horizontal conduit channel
        wr = 9; wg = 12; wb = 19;
        if (y >= 53 && y <= 55) {
          wr = 18; wg = 42; wb = 54;
          wer = 0; weg = 110; web = 128;
        }
      } else if (bandY === 3) {
        // Upper coping trim band
        wr = 20; wg = 26; wb = 37;
      } else if (halfX === 1) {
        wr = 17; wg = 22; wb = 33;
      }

      // Vertical panel seams every 1m (x = 0, 64, 127)
      if (x < 2 || x >= 126 || Math.abs(x - 64) <= 1) {
        wr = 8; wg = 11; wb = 16;
      }
      // Subtle tech L-rib bevel
      if ((y === 24 && x > 14 && x < 50) || (x === 15 && y >= 24 && y < 42)) {
        wr = 24; wg = 34; wb = 48;
      }
      if (y >= 84 && y <= 87 && ((x >= 18 && x <= 22) || (x >= 82 && x <= 86))) {
        wer = 0; weg = 140; web = 160;
      }

      setPx(wallCol, idx, wr, wg, wb);
      setPx(wallEm, idx, wer, weg, web);
    }
  }

  cachedTextures = {
    topColor: makeDataTex(topCol, size),
    topEmissive: makeDataTex(topEm, size),
    wallColor: makeDataTex(wallCol, size),
    wallEmissive: makeDataTex(wallEm, size),
  };
  return cachedTextures;
}

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const tex = getCachedTextures();

  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  // Rescale UVs per face in world units (2m tile)
  const faceScales = [
    [d / 2, h / 2], // +X
    [d / 2, h / 2], // -X
    [w / 2, d / 2], // +Y (top)
    [w / 2, d / 2], // -Y (bottom)
    [w / 2, h / 2], // +Z
    [w / 2, h / 2], // -Z
  ];
  for (let f = 0; f < 6; f++) {
    const su = faceScales[f][0];
    const sv = faceScales[f][1];
    const base = f * 4;
    for (let v = 0; v < 4; v++) {
      const i = base + v;
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
  }
  uv.needsUpdate = true;

  const wallMat = new THREE.MeshStandardMaterial({
    map: tex.wallColor,
    emissive: 0xffffff,
    emissiveMap: tex.wallEmissive,
    emissiveIntensity: 0.18,
    roughness: 0.58,
    metalness: 0.55,
    flatShading: true,
  });

  const topMat = new THREE.MeshStandardMaterial({
    map: tex.topColor,
    emissive: 0xffffff,
    emissiveMap: tex.topEmissive,
    emissiveIntensity: 0.26,
    roughness: 0.52,
    metalness: 0.55,
    flatShading: true,
  });

  const bottomMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    roughness: 0.75,
    metalness: 0.4,
    flatShading: true,
  });

  const box = new THREE.Mesh(geo, [wallMat, wallMat, topMat, bottomMat, wallMat, wallMat]);
  box.position.y = h / 2;
  box.castShadow = true;
  box.receiveShadow = true;

  const edgeMat = new THREE.LineBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.28,
  });
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 15), edgeMat);
  edges.castShadow = false;
  edges.receiveShadow = false;
  box.add(edges);

  group.add(box);

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const g = desyncState.glitch || 0;
    edgeMat.opacity = 0.28 + Math.min(0.22, g * 0.18);
  };

  return group;
}
