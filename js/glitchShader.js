// Screen-space glitch: horizontal slice tearing, RGB split, noise, scanlines, cyan tint.
// `amount` 0 = clean, ~1 = full snap glitch.
export const GlitchShader = {
  uniforms: { tDiffuse: { value: null }, amount: { value: 0 }, time: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float amount; uniform float time; varying vec2 vUv;
    float rand(vec2 c){ return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv; float a = amount;
      float band = floor(uv.y * 28.0);
      float tick = floor(time * 30.0);
      if (rand(vec2(band, tick)) < a * 0.55) uv.x += (rand(vec2(band, tick + 1.0)) - 0.5) * 0.18 * a;
      float s = 0.014 * a + 0.0012;
      vec3 col = vec3(texture2D(tDiffuse, uv + vec2(s, 0.0)).r,
                      texture2D(tDiffuse, uv).g,
                      texture2D(tDiffuse, uv - vec2(s, 0.0)).b);
      col += (rand(uv * (time + 1.0)) - 0.5) * 0.3 * a;
      col *= 1.0 - 0.12 * min(a, 1.0) * (0.5 + 0.5 * sin(uv.y * 900.0));
      col = mix(col, col * vec3(0.7, 1.15, 1.35), clamp(a, 0.0, 1.0) * 0.35);
      gl_FragColor = vec4(col, 1.0);
    }`,
};
