import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [3, 1, 0.1]; // PIVOT: center

// 5x7 crisp neon-tube bitmap glyphs (each row is 5 bits, MSB on left)
const FONT_5X7 = {
  ' ': [0, 0, 0, 0, 0, 0, 0],
  'A': [14, 17, 17, 31, 17, 17, 17],
  'B': [30, 17, 17, 30, 17, 17, 30],
  'C': [14, 17, 16, 16, 16, 17, 14],
  'D': [30, 17, 17, 17, 17, 17, 30],
  'E': [31, 16, 16, 30, 16, 16, 31],
  'F': [31, 16, 16, 30, 16, 16, 16],
  'G': [14, 17, 16, 23, 17, 17, 14],
  'H': [17, 17, 17, 31, 17, 17, 17],
  'I': [14, 4, 4, 4, 4, 4, 14],
  'J': [7, 2, 2, 2, 2, 18, 12],
  'K': [17, 18, 20, 24, 20, 18, 17],
  'L': [16, 16, 16, 16, 16, 16, 31],
  'M': [17, 27, 21, 21, 17, 17, 17],
  'N': [17, 25, 21, 19, 17, 17, 17],
  'O': [14, 17, 17, 17, 17, 17, 14],
  'P': [30, 17, 17, 30, 16, 16, 16],
  'Q': [14, 17, 17, 17, 21, 18, 13],
  'R': [30, 17, 17, 30, 20, 18, 17],
  'S': [15, 16, 16, 14, 1, 1, 30],
  'T': [31, 4, 4, 4, 4, 4, 4],
  'U': [17, 17, 17, 17, 17, 17, 14],
  'V': [17, 17, 17, 17, 17, 10, 4],
  'W': [17, 17, 17, 21, 21, 27, 17],
  'X': [17, 17, 10, 4, 10, 17, 17],
  'Y': [17, 17, 10, 4, 4, 4, 4],
  'Z': [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 2, 4, 8, 31],
  '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [14, 16, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 1, 14],
  '-': [0, 0, 0, 31, 0, 0, 0],
  ':': [0, 4, 4, 0, 4, 4, 0],
  '/': [1, 2, 2, 4, 8, 8, 16],
  '.': [0, 0, 0, 0, 0, 4, 4],
  '!': [4, 4, 4, 4, 4, 0, 4],
};

function buildSignTexture(text) {
  const tw = 256;
  const th = 64;
  const raw = new Float32Array(tw * th);
  const chars = text.length;
  const cellW = Math.min(20, Math.floor((tw - 16) / Math.max(1, chars)));
  const pxScale = Math.max(1, Math.min(4, Math.floor(cellW / 6)));
  const charPxW = 5 * pxScale;
  const gapPx = Math.max(1, pxScale);
  const totalW = chars * charPxW + Math.max(0, chars - 1) * gapPx;
  const startX = Math.floor((tw - totalW) * 0.5);
  const startY = Math.floor((th - 7 * pxScale) * 0.5);

  for (let c = 0; c < chars; c++) {
    const glyph = FONT_5X7[text[c]] || FONT_5X7[' '];
    const gx = startX + c * (charPxW + gapPx);
    for (let row = 0; row < 7; row++) {
      const bits = glyph[row];
      for (let col = 0; col < 5; col++) {
        if ((bits & (16 >> col)) === 0) continue;
        const bx = gx + col * pxScale;
        const by = startY + row * pxScale;
        for (let dy = 0; dy < pxScale; dy++) {
          for (let dx = 0; dx < pxScale; dx++) {
            const x = bx + dx;
            const y = by + dy;
            if (x >= 0 && x < tw && y >= 0 && y < th) {
              raw[y * tw + x] = 1.0;
            }
          }
        }
      }
    }
  }

  // Soft neon halo pass around tube pixels
  const data = new Uint8Array(tw * th * 4);
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const core = raw[y * tw + x];
      let halo = 0;
      for (let oy = -2; oy <= 2; oy++) {
        const ny = y + oy;
        if (ny < 0 || ny >= th) continue;
        for (let ox = -2; ox <= 2; ox++) {
          const nx = x + ox;
          if (nx < 0 || nx >= tw) continue;
          const v = raw[ny * tw + nx];
          if (v > 0) {
            const w = 1.0 / (1.0 + ox * ox + oy * oy);
            if (w > halo) halo = w;
          }
        }
      }
      const lum = Math.min(255, Math.round((core * 0.65 + halo * 0.55) * 255));
      const cByte = Math.round(core * 255);
      const idx = (y * tw + x) * 4;
      data[idx] = lum;
      data[idx + 1] = cByte;
      data[idx + 2] = 255;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, tw, th, THREE.RGBAFormat);
  tex.flipY = true;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];
  const text = String(options.text || 'SECTOR 01').toUpperCase().slice(0, 18);
  const colour = options.color === 'mint' ? PALETTE.safeMint : PALETTE.clientCyan;

  const group = new THREE.Group();

  const backingMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    emissive: 0x051018,
    emissiveIntensity: 0.2,
    roughness: 0.45,
    metalness: 0.8,
    flatShading: true,
  });
  const backSlab = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, Math.max(0.03, d * 0.55)),
    backingMat
  );
  backSlab.position.z = -d * 0.2;
  backSlab.castShadow = true;
  backSlab.receiveShadow = true;

  const edgeMat = new THREE.LineBasicMaterial({
    color: colour,
    transparent: true,
    opacity: 0.68,
  });
  backSlab.add(new THREE.LineSegments(new THREE.EdgesGeometry(backSlab.geometry, 15), edgeMat));
  group.add(backSlab);

  const tex = buildSignTexture(text);
  const signMat = new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTex: { value: tex },
        uColor: { value: new THREE.Color(colour) },
        uTime: { value: 0 },
        uGlitch: { value: 0 },
        uCharCount: { value: Math.max(1, text.length) },
      },
    ]),
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex;
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uGlitch;
      uniform float uCharCount;
      varying vec2 vUv;
      #include <fog_pars_fragment>
      void main() {
        vec4 s = texture2D(uTex, vUv);
        float glow = s.r;
        float core = s.g;
        if (glow < 0.04) discard;

        float buzz = 0.92 + 0.08 * sin(uTime * 42.0);
        float letterIdx = floor(vUv.x * uCharCount);
        float slot = floor(uTime * 11.0);
        float stutter = fract(sin((letterIdx + 1.0) * 91.7 + slot * 17.3) * 43758.5453);
        float drop = step(0.955 - clamp(uGlitch * 0.22, 0.0, 0.35), stutter);
        float flicker = mix(1.0, 0.22, drop);

        vec3 col = mix(uColor, vec3(1.0), core * 0.55);
        float alpha = clamp(glow * buzz * flicker * 1.15, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
  });

  const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.92, h * 0.82), signMat);
  face.position.z = d * 0.16;
  group.add(face);

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    signMat.uniforms.uTime.value = time;
    signMat.uniforms.uGlitch.value = desyncState.glitch || 0;
    edgeMat.opacity = 0.62 + 0.15 * Math.sin(time * 5.0);
  };

  return group;
}
