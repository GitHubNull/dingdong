export const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };
export const smoother = (t: number) => { const x = clamp(t); return x * x * x * (x * (x * 6 - 15) + 10); };
export const outCubic = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const inOutCubic = (t: number) => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
export const outExpo = (t: number) => clamp(t) === 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t));
export const pulse = (t: number, center: number, width: number) => Math.exp(-Math.pow((t - center) / width, 2));
export const segment = (time: number, start: number, end: number) => clamp((time - start) / (end - start));
export const hash = (value: number) => {
  const x = Math.sin(value * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
};
export const seeded = (seed: number, index: number) => hash(seed + index * 17.17);
