import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [2, 0.02, 2]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];
  const kind = options.kind === 'wait_here' || options.kind === 'caution' ? options.kind : 'arrow';

  const group = new THREE.Group();
  const isCaution = kind === 'caution';
  const kindCode = kind === 'arrow' ? 0 : (kind === 'wait_here' ? 1 : 2);
  const colHex = kind === 'wait_here' ? PALETTE.safeMint : (isCaution ? PALETTE.hazardAmber : PALETTE.clientCyan);

  const mat = new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    blending: isCaution ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uKind: { value: kindCode },
        uSize: { value: new THREE.Vector2(w, d) },
        uColor: { value: new THREE.Color(colHex) },
        uVoid: { value: new THREE.Color(PALETTE.voidDark) },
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
      uniform float uTime;
      uniform float uKind;
      uniform vec2 uSize;
      uniform vec3 uColor;
      uniform vec3 uVoid;
      varying vec2 vUv;
      #include <fog_pars_fragment>
      void main() {
        vec2 wp = (vUv - 0.5) * uSize;
        float ax = abs(vUv.x - 0.5) * 2.0;
        float az = 1.0 - vUv.y; // 0 at -Z tail, 1 at +Z nose (after rx = -PI/2)

        vec3 col = uColor;
        float alpha = 0.0;

        if (uKind < 0.5) {
          // ARROW: cyan chevrons scrolling toward +Z
          float body = step(ax, 0.78);
          float phase = fract((wp.y / 1.0) - uTime * 1.15 - abs(wp.x) * 0.75);
          // Flip so tip points +Z (uv.y = 0 -> +Z after -PI/2 rotation on X)
          float chevCoord = fract((-wp.y * 0.85) - uTime * 1.2 + abs(wp.x) * 0.9);
          float chev = smoothstep(0.45, 0.48, chevCoord) * smoothstep(0.86, 0.82, chevCoord) * body;
          float rails = smoothstep(0.76, 0.80, ax) * smoothstep(0.92, 0.88, ax);
          float zFade = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
          alpha = clamp((chev * 0.85 + rails * 0.45) * zFade, 0.0, 0.92);
        } else if (uKind < 1.5) {
          // WAIT_HERE: pulsing mint bracket ring + pause glyph
          float pulse = 0.72 + 0.28 * sin(uTime * 3.0);
          vec2 p = abs(vUv - 0.5) * 2.0;
          float border = smoothstep(0.86, 0.89, max(p.x, p.y)) * smoothstep(0.99, 0.96, max(p.x, p.y));
          float corners = step(0.55, min(p.x, p.y));
          float rad = length(vUv - 0.5) * 2.0;
          float ring = smoothstep(0.46, 0.49, rad) * smoothstep(0.60, 0.57, rad);
          float barL = step(abs(vUv.x - 0.42), 0.045) * step(abs(vUv.y - 0.5), 0.16);
          float barR = step(abs(vUv.x - 0.58), 0.045) * step(abs(vUv.y - 0.5), 0.16);
          float pauseGlyph = max(barL, barR);
          alpha = clamp((border * corners * 0.8 + ring * 0.75 + pauseGlyph * 0.95) * pulse, 0.0, 0.95);
        } else {
          // CAUTION: world-scaled amber/black diagonal hazard stripes
          float diag = fract((wp.x + wp.y) * 1.4);
          float stripe = step(0.5, diag);
          vec2 edge = abs(vUv - 0.5) * 2.0;
          float frame = step(0.92, max(edge.x, edge.y));
          float shimmer = 0.88 + 0.12 * sin(uTime * 2.5);
          col = mix(uVoid, uColor * shimmer, max(stripe, frame));
          alpha = 0.88;
        }

        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
  });

  const decal = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  decal.rotation.x = -Math.PI / 2;
  decal.position.y = Math.max(0.018, h);
  group.add(decal);

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    mat.uniforms.uTime.value = time;
  };

  return group;
}
