// Screen-space glitch: horizontal slice tearing, RGB split, noise, scanlines, cyan tint.
// `amount` 0 = clean, ~1 = full snap glitch. Sub-effects are parameterized via uniforms.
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
    varying vec2 vUv;
    float rand(vec2 c){ return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv; float a = amount;
      if (a <= 0.0001 && uRgbBase <= 0.00001) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }
      float band = floor(uv.y * max(1.0, uSliceBands));
      float tick = floor(time * 30.0);
      if (uSliceAmount > 0.001 && rand(vec2(band, tick)) < a * 0.55 * min(uSliceAmount, 1.5)) {
        uv.x += (rand(vec2(band, tick + 1.0)) - 0.5) * 0.18 * a * uSliceAmount;
      }
      float s = 0.014 * a * uRgbAmount + uRgbBase;
      vec3 col = vec3(texture2D(tDiffuse, uv + vec2(s, 0.0)).r,
                      texture2D(tDiffuse, uv).g,
                      texture2D(tDiffuse, uv - vec2(s, 0.0)).b);
      col += (rand(uv * (time + 1.0)) - 0.5) * 0.3 * a * uNoiseAmount;
      col *= 1.0 - 0.12 * min(a, 1.0) * uScanlineAmount * (0.5 + 0.5 * sin(uv.y * 900.0));
      col = mix(col, col * vec3(0.7, 1.15, 1.35), clamp(a * uTintAmount, 0.0, 1.0) * 0.35);
      gl_FragColor = vec4(col, 1.0);
    }`,
};
