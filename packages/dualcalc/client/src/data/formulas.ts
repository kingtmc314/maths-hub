import { CONSTANTS } from "./constants";
import { CalcError } from "@/engine/types";

export interface FormulaInput {
  key: string;
  label: string;
  unit?: string;
  /** Identity of the dedicated formula variable, not an ordinary A–M register. */
  memoryKey?: string;
  /** Teaching example only; never an initial formula-memory value. */
  defaultValue?: string;
}

export interface FormulaOutput {
  label: string;
  value: number;
  unit?: string;
  complex?: { re: number; im: number };
}

export interface BuiltinFormula {
  id: number;
  nameZh: string;
  nameEn: string;
  category: string;
  expression: string;
  latex: string;
  inputs: FormulaInput[];
  compute: (v: Record<string, number>) => FormulaOutput[];
  note?: string;
}

const deg = (x: number) => (x * Math.PI) / 180;
const constant = (id: number) => Number(CONSTANTS.find((c) => c.id === id)!.value);
const input = (key: string, label: string, memoryKey: string, defaultValue: string): FormulaInput => ({
  key,
  label,
  memoryKey,
  defaultValue,
});
const positive = (...values: number[]) => {
  if (values.some((x) => !Number.isFinite(x) || x <= 0)) throw new CalcError("Math ERROR");
};
const requireDomain = (ok: boolean) => {
  if (!ok) throw new CalcError("Math ERROR");
};

function normalArea(x: number): number {
  if (x === 0) return 0;
  if (x >= 8) return 0.5;
  let term = x;
  let sum = x;
  for (let n = 1; n < 300; n++) {
    term *= (x * x) / (2 * n + 1);
    sum += term;
    if (Math.abs(term) <= Math.abs(sum) * 1e-16) break;
  }
  return Math.min(0.5, (Math.exp((-x * x) / 2) * sum) / Math.sqrt(2 * Math.PI));
}

export const FORMULAS: BuiltinFormula[] = [
  {
    id: 1,
    nameZh: "一元二次方程",
    nameEn: "Quadratic equation",
    category: "方程",
    expression: "ax²+bx+c=0",
    latex: "ax^2 + bx + c = 0",
    inputs: [input("A", "a", "a", "1"), input("B", "b", "b", "-3"), input("C", "c", "c", "2")],
    compute: ({ A, B, C }) => {
      requireDomain(A !== 0);
      const discriminant = B * B - 4 * A * C;
      if (discriminant < 0) {
        const re = -B / (2 * A);
        const im = Math.sqrt(-discriminant) / Math.abs(2 * A);
        const cleanRe = Math.abs(re) < 1e-14 ? 0 : re;
        return [
          { label: "x₁", value: cleanRe, complex: { re: cleanRe, im } },
          { label: "x₂", value: cleanRe, complex: { re: cleanRe, im: -im } },
        ];
      }
      const root = Math.sqrt(discriminant);
      const q = -0.5 * (B + (B >= 0 ? root : -root));
      const plus = q === 0 ? 0 : B >= 0 ? C / q : q / A;
      const minus = q === 0 ? 0 : B >= 0 ? q / A : C / q;
      return [
        { label: "x₁", value: plus },
        { label: "x₂", value: minus },
      ];
    },
    note: "同時支援實根與複數共軛根 a ± bi（a ≠ 0）。",
  },
  {
    id: 2,
    nameZh: "餘弦定律",
    nameEn: "Cosine theorem",
    category: "幾何",
    expression: "a=√(b²+c²−2bc cosθ)",
    latex: "a = \\sqrt{b^2 + c^2 - 2bc\\cos\\theta}",
    inputs: [input("B", "b", "b", "3"), input("C", "c", "c", "4"), input("T", "θ (°)", "theta", "60")],
    compute: ({ B, C, T }) => {
      positive(B, C);
      requireDomain(T > 0 && T <= 180);
      return [{ label: "a", value: Math.hypot(B - C, 2 * Math.sqrt(B) * Math.sqrt(C) * Math.sin(deg(T) / 2)) }];
    },
  },
  {
    id: 3,
    nameZh: "希羅公式",
    nameEn: "Heron's formula",
    category: "幾何",
    expression: "S=√(s(s−a)(s−b)(s−c))",
    latex: "S = \\sqrt{s(s-a)(s-b)(s-c)},\\; s=\\tfrac{a+b+c}{2}",
    inputs: [input("A", "a", "a", "8"), input("B", "b", "b", "5"), input("C", "c", "c", "5")],
    compute: ({ A, B, C }) => {
      positive(A, B, C);
      const [a, b, c] = [A, B, C].sort((x, y) => y - x);
      requireDomain(c > a - b);
      return [{ label: "S", value: Math.sqrt((a + (b + c)) * (c - (a - b)) * (c + (a - b)) * (a + (b - c))) / 4 }];
    },
  },
  {
    id: 4,
    nameZh: "標準常態累積機率 P(x)",
    nameEn: "Normal probability P(x)",
    category: "統計",
    expression: "P(x)=Pr(Z≤x)",
    latex: "P(x) = \\Pr(Z \\le x)",
    inputs: [input("Z", "x", "x", "1")],
    compute: ({ Z }) => {
      requireDomain(Z >= 0 && Z < 1e50);
      return [{ label: "P", value: 0.5 + normalArea(Z) }];
    },
  },
  {
    id: 5,
    nameZh: "標準常態中央機率 Q(x)",
    nameEn: "Normal probability Q(x)",
    category: "統計",
    expression: "Q(x)=Pr(0≤Z≤|x|)",
    latex: "Q(x) = \\Pr(0 \\le Z \\le x)",
    inputs: [input("Z", "x", "x", "1")],
    compute: ({ Z }) => {
      requireDomain(Z >= 0 && Z < 1e50);
      return [{ label: "Q", value: normalArea(Z) }];
    },
  },
  {
    id: 6,
    nameZh: "庫倫定律",
    nameEn: "Coulomb's law",
    category: "電磁",
    expression: "F=Qq/(4πε₀r²)",
    latex: "F = \\frac{Qq}{4\\pi\\varepsilon_0 r^2}",
    inputs: [input("Q1", "Q (C)", "Q", "1e-6"), input("Q2", "q (C)", "q", "1e-6"), input("R", "r (m)", "r", "0.1")],
    compute: ({ Q1, Q2, R }) => {
      positive(R);
      return [{ label: "F", value: (Q1 * Q2) / (4 * Math.PI * constant(32) * R * R), unit: "N" }];
    },
  },
  {
    id: 7,
    nameZh: "導體電阻",
    nameEn: "Resistance of a conductor",
    category: "電磁",
    expression: "R=ρℓ/S",
    latex: "R = \\frac{\\rho \\ell}{S}",
    inputs: [input("RHO", "ρ (Ω·m)", "rho", "1.7e-8"), input("L", "ℓ (m)", "ell", "1"), input("A", "S (m²)", "S", "1e-6")],
    compute: ({ RHO, L, A }) => {
      positive(RHO, L, A);
      return [{ label: "R", value: (RHO * L) / A, unit: "Ω" }];
    },
  },
  {
    id: 8,
    nameZh: "磁力",
    nameEn: "Magnetic force",
    category: "電磁",
    expression: "F=IBℓ sinθ",
    latex: "F = I B \\ell \\sin\\theta",
    inputs: [input("I", "I (A)", "I", "2"), input("B", "B (T)", "B", "1"), input("L", "ℓ (m)", "ell", "0.5"), input("T", "θ (°)", "theta", "90")],
    compute: ({ B, I, L, T }) => {
      positive(L);
      requireDomain(Math.abs(T) <= 90);
      return [{ label: "F", value: B * I * L * Math.sin(deg(T)), unit: "N" }];
    },
  },
  {
    id: 9,
    nameZh: "RC 串聯電路：R 端電壓",
    nameEn: "RC resistor terminal voltage",
    category: "電磁",
    expression: "VR=V e^(−t/(CR))",
    latex: "V_R = V e^{-t/(CR)}",
    inputs: [input("V", "V (V)", "V", "5"), input("C", "C (F)", "C", "1e-6"), input("R", "R (Ω)", "R", "1000"), input("T", "t (s)", "t", "0.001")],
    compute: ({ V, R, C, T }) => {
      positive(R, C, T);
      return [{ label: "VR", value: V * Math.exp(-T / (R * C)), unit: "V" }];
    },
  },
  {
    id: 10,
    nameZh: "電壓增益（分貝）",
    nameEn: "Voltage gain",
    category: "電磁",
    expression: "G=20 log₁₀(E'/E)",
    latex: "G = 20\\log_{10}\\!\\left(\\frac{E'}{E}\\right)",
    inputs: [input("VIN", "E (V)", "E", "1"), input("VOUT", "E' (V)", "Eprime", "10")],
    compute: ({ VIN, VOUT }) => {
      requireDomain(VIN !== 0 && VOUT / VIN > 0);
      return [{ label: "G", value: 20 * Math.log10(VOUT / VIN), unit: "dB" }];
    },
  },
  {
    id: 11,
    nameZh: "LRC 串聯阻抗",
    nameEn: "LRC series impedance",
    category: "電磁",
    expression: "Z=√(R²+(2πfL−1/(2πfC))²)",
    latex: "Z = \\sqrt{R^2 + \\left(2\\pi f L - \\frac{1}{2\\pi f C}\\right)^2}",
    inputs: [input("R", "R (Ω)", "R", "100"), input("F", "f (Hz)", "f", "50"), input("L", "L (H)", "L", "0.1"), input("C", "C (F)", "C", "1e-6")],
    compute: ({ R, L, C, F }) => {
      positive(R, L, C, F);
      const w = 2 * Math.PI * F;
      return [{ label: "Z", value: Math.hypot(R, w * L - 1 / (w * C)), unit: "Ω" }];
    },
  },
  {
    id: 12,
    nameZh: "LRC 並聯阻抗",
    nameEn: "LRC parallel impedance",
    category: "電磁",
    expression: "Z=1/√((1/R)²+(2πfC−1/(2πfL))²)",
    latex: "Z = \\frac{1}{\\sqrt{R^{-2} + \\left(2\\pi f C - \\frac{1}{2\\pi f L}\\right)^2}}",
    inputs: [input("R", "R (Ω)", "R", "100"), input("F", "f (Hz)", "f", "50"), input("L", "L (H)", "L", "0.1"), input("C", "C (F)", "C", "1e-6")],
    compute: ({ R, L, C, F }) => {
      positive(R, L, C, F);
      const w = 2 * Math.PI * F;
      return [{ label: "Z", value: 1 / Math.hypot(1 / R, w * C - 1 / (w * L)), unit: "Ω" }];
    },
  },
  {
    id: 13,
    nameZh: "LC 振盪頻率",
    nameEn: "LC oscillation frequency",
    category: "電磁",
    expression: "f₁=1/(2π√(LC))",
    latex: "f_1 = \\frac{1}{2\\pi\\sqrt{LC}}",
    inputs: [input("L", "L (H)", "L", "0.1"), input("C", "C (F)", "C", "1e-6")],
    compute: ({ L, C }) => {
      positive(L, C);
      return [{ label: "f₁", value: 1 / (2 * Math.PI * Math.sqrt(L) * Math.sqrt(C)), unit: "Hz" }];
    },
  },
  {
    id: 14,
    nameZh: "下落距離（含初速度）",
    nameEn: "Distance of drop",
    category: "力學",
    expression: "S=v₁t+gt²/2",
    latex: "S = v_1 t + \\tfrac{1}{2}gt^2",
    inputs: [input("V1", "v₁ (m/s)", "v1", "3"), input("T", "t (s)", "t", "2")],
    compute: ({ V1, T }) => {
      positive(T);
      return [{ label: "S", value: V1 * T + (constant(35) * T * T) / 2, unit: "m" }];
    },
  },
  {
    id: 15,
    nameZh: "單擺週期",
    nameEn: "Simple pendulum period",
    category: "力學",
    expression: "T=2π√(ℓ/g)",
    latex: "T = 2\\pi\\sqrt{\\frac{\\ell}{g}}",
    inputs: [input("L", "ℓ (m)", "ell", "1")],
    compute: ({ L }) => {
      positive(L);
      return [{ label: "T", value: 2 * Math.PI * Math.sqrt(L / constant(35)), unit: "s" }];
    },
  },
  {
    id: 16,
    nameZh: "彈簧擺週期",
    nameEn: "Spring pendulum period",
    category: "力學",
    expression: "T=2π√(m/k)",
    latex: "T = 2\\pi\\sqrt{\\frac{m}{k}}",
    inputs: [input("M", "m (kg)", "m", "1"), input("K", "k (N/m)", "k", "10")],
    compute: ({ M, K }) => {
      positive(M, K);
      return [{ label: "T", value: 2 * Math.PI * Math.sqrt(M / K), unit: "s" }];
    },
  },
  {
    id: 17,
    nameZh: "都卜勒效應（移動觀察者）",
    nameEn: "Doppler effect",
    category: "波動",
    expression: "f=f₁(v−u)/(v−v₁)",
    latex: "f = f_1 \\frac{v - u}{v - v_1}",
    inputs: [input("F", "f₁ (Hz)", "f1", "440"), input("V", "v (m/s)", "v", "340"), input("VS", "v₁ (m/s)", "v1", "34"), input("U", "u (m/s)", "u", "20")],
    compute: ({ F, V, VS, U }) => {
      positive(F);
      requireDomain(V !== VS && (V - U) / (V - VS) > 0);
      return [{ label: "f", value: (F * (V - U)) / (V - VS), unit: "Hz" }];
    },
  },
  {
    id: 18,
    nameZh: "理想氣體壓力",
    nameEn: "Ideal gas pressure",
    category: "熱學",
    expression: "P=nRT/V",
    latex: "P = \\frac{nRT}{V}",
    inputs: [input("N", "n (mol)", "n", "1"), input("T", "T (K)", "T", "293"), input("V", "V (m³)", "V", "0.024")],
    compute: ({ N, T, V }) => {
      positive(N, T, V);
      return [{ label: "P", value: (N * constant(27) * T) / V, unit: "Pa" }];
    },
  },
  {
    id: 19,
    nameZh: "離心力（線速度）",
    nameEn: "Centrifugal force",
    category: "力學",
    expression: "F=mv²/r",
    latex: "F = \\frac{mv^2}{r}",
    inputs: [input("M", "m (kg)", "m", "2"), input("V", "v (m/s)", "v", "3"), input("R", "r (m)", "r", "2")],
    compute: ({ M, V, R }) => {
      positive(M, V, R);
      return [{ label: "F", value: (M * V * V) / R, unit: "N" }];
    },
  },
  {
    id: 20,
    nameZh: "彈性位能",
    nameEn: "Elastic energy",
    category: "力學",
    expression: "U=Kx²/2",
    latex: "U = \\tfrac{1}{2}Kx^2",
    inputs: [input("K", "K (N/m)", "K", "10"), input("X", "x (m)", "x", "0.1")],
    compute: ({ K, X }) => {
      positive(K, X);
      return [{ label: "U", value: (K * X * X) / 2, unit: "J" }];
    },
  },
  {
    id: 21,
    nameZh: "伯努利固定值",
    nameEn: "Bernoulli's theorem",
    category: "流體",
    expression: "C=v²/2+P/ρ+gz",
    latex: "C = \\tfrac{1}{2}v^2 + \\frac{P}{\\rho} + gz",
    inputs: [input("V", "v (m/s)", "v", "2"), input("Z", "z (m)", "z", "3"), input("RHO", "ρ (kgf/m³)", "rho", "1000"), input("P", "P (kgf/m²)", "P", "100")],
    compute: ({ V, Z, RHO, P }) => {
      positive(V, Z, RHO, P);
      return [{ label: "C", value: (V * V) / 2 + P / RHO + constant(35) * Z, unit: "m²/s²" }];
    },
  },
  {
    id: 22,
    nameZh: "視距測量（高度）",
    nameEn: "Stadia height",
    category: "地球",
    expression: "h=Kℓ sin(2θ)/2+C sinθ",
    latex: "h = \\tfrac{1}{2}K\\ell\\sin 2\\theta + C\\sin\\theta",
    inputs: [input("K", "K", "K", "100"), input("L", "ℓ (m)", "ell", "2"), input("T", "θ (°)", "theta", "30"), input("C", "C (m)", "C", "0")],
    compute: ({ K, L, T, C }) => {
      positive(L);
      requireDomain(T > 0 && T < 90);
      return [{ label: "h", value: (K * L * Math.sin(2 * deg(T))) / 2 + C * Math.sin(deg(T)), unit: "m" }];
    },
  },
  {
    id: 23,
    nameZh: "視距測量（水平距離）",
    nameEn: "Stadia distance",
    category: "地球",
    expression: "S=Kℓ cos²θ+C cosθ",
    latex: "S = K\\ell\\cos^2\\theta + C\\cos\\theta",
    inputs: [input("K", "K", "K", "100"), input("L", "ℓ (m)", "ell", "2"), input("T", "θ (°)", "theta", "30"), input("C", "C (m)", "C", "0")],
    compute: ({ K, L, T, C }) => {
      positive(L);
      requireDomain(T > 0 && T < 90);
      const cos = Math.cos(deg(T));
      return [{ label: "S", value: K * L * cos * cos + C * cos, unit: "m" }];
    },
  },
];
