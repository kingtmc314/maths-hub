export const TRIG_FUNCTIONS = [
  { key: 'sin', zh: '正弦', en: 'Sine', short: 'sin', color: '#2563EB', tex: '\\sin\\theta' },
  { key: 'cos', zh: '餘弦', en: 'Cosine', short: 'cos', color: '#E4572E', tex: '\\cos\\theta' },
  { key: 'tan', zh: '正切', en: 'Tangent', short: 'tan', color: '#6D4AFF', tex: '\\tan\\theta' },
  { key: 'csc', zh: '餘割', en: 'Cosecant', short: 'csc', color: '#0F766E', tex: '\\csc\\theta' },
  { key: 'sec', zh: '正割', en: 'Secant', short: 'sec', color: '#B45309', tex: '\\sec\\theta' },
  { key: 'cot', zh: '餘切', en: 'Cotangent', short: 'cot', color: '#BE185D', tex: '\\cot\\theta' },
];

export const FN_MAP = Object.fromEntries(TRIG_FUNCTIONS.map((f) => [f.key, f]));

export function fnValue(key, theta) {
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  switch (key) {
    case 'sin':
      return s;
    case 'cos':
      return c;
    case 'tan':
      return Math.abs(c) < 1e-12 ? null : s / c;
    case 'csc':
      return Math.abs(s) < 1e-12 ? null : 1 / s;
    case 'sec':
      return Math.abs(c) < 1e-12 ? null : 1 / c;
    case 'cot':
      return Math.abs(s) < 1e-12 ? null : c / s;
    default:
      return null;
  }
}

export function quadrantOf(theta) {
  const twoPi = Math.PI * 2;
  let t = theta % twoPi;
  if (t < 0) t += twoPi;
  const eps = 1e-9;
  if (Math.abs(t) < eps || Math.abs(t - Math.PI / 2) < eps || Math.abs(t - Math.PI) < eps || Math.abs(t - (3 * Math.PI) / 2) < eps) {
    return { q: 0, key: 'axis' };
  }
  if (t < Math.PI / 2) return { q: 1, key: 'I' };
  if (t < Math.PI) return { q: 2, key: 'II' };
  if (t < (3 * Math.PI) / 2) return { q: 3, key: 'III' };
  return { q: 4, key: 'IV' };
}

export const CAST = {
  I: { letter: 'A', zh: '全部為正', en: 'All positive', color: '#0E7C7B' },
  II: { letter: 'S', zh: '正弦為正', en: 'Sin positive', color: '#2563EB' },
  III: { letter: 'T', zh: '正切為正', en: 'Tan positive', color: '#6D4AFF' },
  IV: { letter: 'C', zh: '餘弦為正', en: 'Cos positive', color: '#E4572E' },
  axis: { letter: '—', zh: '軸上', en: 'On an axis', color: '#5F7178' },
};

export function referenceAngle(theta) {
  const twoPi = Math.PI * 2;
  let t = theta % twoPi;
  if (t < 0) t += twoPi;
  const candidates = [t, Math.abs(t - Math.PI), Math.abs(t - twoPi)];
  return Math.min(...candidates);
}
