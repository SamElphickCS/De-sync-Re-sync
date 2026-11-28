// Screen-space edge-only glitch: slice tearing, RGB split, noise, scanlines, tinted by active desync color.
import * as THREE from 'three';

export const GlitchShader = {
  uniforms: {
    tDiffuse: { value: null },
    amount: { value: 0 },
    time: { value: 0 },
    uSliceAmount: { value: 1.0 },
    uSliceBands: { value: 28.0 },
    uRgbAmount: { value: 1.0 },
    uRgbBase: { value: 0.0 },
    uNoiseAmount: { value: 1.0 },
    uScanlineAmount: { value: 1.0 },
    uTintAmount: { value: 1.0 },
    uDesyncColor: { value: new THREE.Color(0x00f0ff) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float amount;
    uniform float time;
    uniform float uSliceAmount;
    uniform float uSliceBands;
    uniform float uRgbAmount;
    uniform float uRgbBase;
    uniform float uNoiseAmount;
    uniform float uScanlineAmount;
    uniform float uTintAmount;
    uniform vec3 uDesyncColor;
    varying vec2 vUv;
    float rand(vec2 c){ return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 centered = (vUv - 0.5) * 2.0;
      float edgeBox = max(abs(centered.x), abs(centered.y));
      float edgeRad = length(centered * vec2(1.0, 0.92));
      float edgeMask = smoothstep(0.56, 0.98, max(edgeBox, edgeRad * 0.78));

      vec2 uv = vUv;
      float a = amount;
      if ((a <= 0.0001 && uRgbBase <= 0.00001) || edgeMask <= 0.0001) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }

      float band = floor(uv.y * max(1.0, uSliceBands));
      float tick = floor(time * 30.0);
      if (uSliceAmount > 0.001 && rand(vec2(band, tick)) < a * 0.55 * min(uSliceAmount, 1.5) * edgeMask) {
        uv.x += (rand(vec2(band, tick + 1.0)) - 0.5) * 0.16 * a * uSliceAmount * edgeMask;
      }

      float s = (0.014 * a * uRgbAmount + uRgbBase) * edgeMask;
      vec3 col = vec3(
        texture2D(tDiffuse, uv + vec2(s, 0.0)).r,
        texture2D(tDiffuse, uv).g,
        texture2D(tDiffuse, uv - vec2(s, 0.0)).b
      );
      col += (rand(uv * (time + 1.0)) - 0.5) * 0.28 * a * uNoiseAmount * edgeMask;
      col *= 1.0 - 0.14 * min(a, 1.0) * uScanlineAmount * edgeMask * (0.5 + 0.5 * sin(uv.y * 900.0));
      vec3 tinted = mix(col * (0.55 + uDesyncColor * 0.75), uDesyncColor, 0.35);
      col = mix(col, tinted, clamp(a * uTintAmount, 0.0, 1.0) * edgeMask * 0.72);
      gl_FragColor = vec4(col, 1.0);
    }`,
};
