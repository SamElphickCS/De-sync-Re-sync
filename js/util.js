export const $ = id => document.getElementById(id);
export const lerp = (a, b, k) => a + (b - a) * k;
export const approach = (v, t, m) => v < t ? Math.min(t, v + m) : Math.max(t, v - m);
export const lerpAngle = (a, b, k) => {
  const d = ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return a + d * k;
};
