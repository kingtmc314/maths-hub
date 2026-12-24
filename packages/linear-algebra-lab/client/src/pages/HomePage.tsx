import { useLanguage } from "@/contexts/LanguageContext";
import KatexRenderer from "@/components/KatexRenderer";
import { Link } from "wouter";
import {
  ArrowUpRight,
  BookOpen,
  Compass,
  Grid3X3,
  Move,
  Sigma,
  Sparkles,
  Triangle,
  Zap,
  type LucideIcon,
} from "lucide-react";

interface StudioModule {
  icon: LucideIcon;
  path: string;
  zh: string;
  en: string;
  subZh: string;
  subEn: string;
  latex: string;
  accent: string;
  bg: string;
  tagZh: string;
  tagEn: string;
}

const STUDIO_MODULES: StudioModule[] = [
  {
    icon: Grid3X3,
    path: "/matrix",
    zh: "矩陣運算與表達式",
    en: "Matrices & Expressions",
    subZh: "支援分數、AB 隱式乘積、A⁻¹、rank、rref、adj 與 2D 視覺變換",
    subEn: "Exact fractions, AB products, A⁻¹, rank, rref, adj & 2D geometry",
    latex: "A^{-1}B,\\; \\operatorname{rref}(A)",
    accent: "#096b62",
    bg: "#eaf5f2",
    tagZh: "M2 核心",
    tagEn: "M2 Core",
  },
  {
    icon: Sigma,
    path: "/system",
    zh: "聯立方程與參數 k",
    en: "Linear Systems & k-Cases",
    subZh: "Cramer 法則、高斯消去與符號參數 k 唯一／無限／無解分類",
    subEn: "Cramer's rule, Gaussian elimination & symbolic k case analysis",
    latex: "A(k)\\mathbf{x}=\\mathbf{b}",
    accent: "#995b0b",
    bg: "#fbf3e2",
    tagZh: "DSE 必考",
    tagEn: "DSE Focus",
  },
  {
    icon: Compass,
    path: "/vector",
    zh: "2D/3D 向量與三角形四心",
    en: "Vectors & Triangle Centres",
    subZh: "點積、叉積、投影、精確弧度與度數夾角、四心及空間二面角",
    subEn: "Dot/cross products, projections, exact radians & degrees, G/I/O/H",
    latex: "\\mathbf{a}\\cdot\\mathbf{b}=|\\mathbf{a}||\\mathbf{b}|\\cos\\theta",
    accent: "#1d5b96",
    bg: "#ebf3fb",
    tagZh: "2D / 3D",
    tagEn: "2D / 3D",
  },
  {
    icon: Sparkles,
    path: "/eigen",
    zh: "特徵值與特徵向量",
    en: "Eigenvalues & Eigenvectors",
    subZh: "完整零空間基底、重根特徵空間、複共軛特徵對與幾何方向圖",
    subEn: "Full nullspace basis, repeated roots, complex pairs & eigen plot",
    latex: "A\\mathbf{v}=\\lambda\\mathbf{v}",
    accent: "#6d3b9e",
    bg: "#f4eefc",
    tagZh: "實數 / 複數",
    tagEn: "Real & ℂ",
  },
  {
    icon: Zap,
    path: "/matrix-power",
    zh: "矩陣 n 次方",
    en: "Matrix Powers Aⁿ",
    subZh: "任意方陣精確二進制快速冪，對角化時同步展開 PDⁿP⁻¹ 符號式",
    subEn: "Exact binary powers for any square matrix + symbolic PDⁿP⁻¹",
    latex: "A^{n}=PD^{n}P^{-1}",
    accent: "#b5472a",
    bg: "#fdefeb",
    tagZh: "任意方陣",
    tagEn: "All Matrices",
  },
  {
    icon: Move,
    path: "/transformation",
    zh: "2D/3D 幾何變換",
    en: "Geometric Transformations",
    subZh: "旋轉、反射、切變、縮放與投影，即時觀察基底像與面積倍率 det A",
    subEn: "Rotations, reflections, shears & projections with live det A",
    latex: "\\mathbf{v}'=A\\mathbf{v},\\;\\det A",
    accent: "#0e7490",
    bg: "#eaf7fa",
    tagZh: "即時動畫",
    tagEn: "Interactive",
  },
];

function StudioHeroGraphic({ zh }: { zh: boolean }) {
  // Luminous deep-navy vector-geometry showcase: transformed unit square + eigen direction + determinant badge
  return (
    <div
      className="studio-pane h-full justify-between p-4 text-slate-100"
      style={{
        background: "linear-gradient(158deg, #0b1224 0%, #101c38 54%, #0b172a 100%)",
        borderColor: "#1e2d4f",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-400/15 px-2.5 py-1 text-xs font-semibold text-cyan-200">
          <span className="h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_8px_#67e8f9]" />
          {zh ? "幾何直覺 · 精確代數" : "Visual Geometry · Exact Algebra"}
        </span>
        <span className="rounded-md border border-slate-700 bg-slate-900/70 px-2 py-0.5 font-mono text-xs text-slate-300">
          ℝ² → ℝ³
        </span>
      </div>

      <svg
        viewBox="0 0 360 248"
        className="my-2 w-full flex-1"
        role="img"
        aria-label={zh ? "線性變換與特徵方向示意圖" : "Linear transformation and eigendirection diagram"}
      >
        <defs>
          <pattern id="launchpad-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="0.85" />
          </pattern>
          <radialGradient id="launchpad-glow" cx="50%" cy="48%" r="55%">
            <stop offset="0%" stopColor="rgba(56,189,248,0.16)" />
            <stop offset="100%" stopColor="rgba(11,18,36,0)" />
          </radialGradient>
          <linearGradient id="para-fill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(45,212,191,0.34)" />
            <stop offset="100%" stopColor="rgba(56,189,248,0.18)" />
          </linearGradient>
          <marker id="arr-teal" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6.5" markerHeight="6.5" orient="auto">
            <path d="M0 0 L8 4 L0 8 Z" fill="#2dd4bf" />
          </marker>
          <marker id="arr-crimson" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6.5" markerHeight="6.5" orient="auto">
            <path d="M0 0 L8 4 L0 8 Z" fill="#fb7185" />
          </marker>
          <marker id="arr-amber" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6.5" markerHeight="6.5" orient="auto">
            <path d="M0 0 L8 4 L0 8 Z" fill="#fbbf24" />
          </marker>
        </defs>
        <rect x="10" y="8" width="340" height="232" rx="12" fill="#091022" stroke="#223359" strokeWidth="1.2" />
        <rect x="10" y="8" width="340" height="232" rx="12" fill="url(#launchpad-grid)" />
        <rect x="10" y="8" width="340" height="232" rx="12" fill="url(#launchpad-glow)" />
        {/* Axes */}
        <line x1="22" y1="196" x2="338" y2="196" stroke="rgba(226,232,240,0.4)" strokeWidth="1.3" />
        <line x1="76" y1="226" x2="76" y2="20" stroke="rgba(226,232,240,0.4)" strokeWidth="1.3" />
        {/* Unit square (dashed) */}
        <polygon
          points="76,196 132,196 132,140 76,140"
          fill="rgba(148,163,184,0.10)"
          stroke="#94a3b8"
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
        <text x="104" y="172" textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          Area=1
        </text>
        {/* Transformed parallelogram A = [[2, 1], [0.5, 1.5]] */}
        <polygon
          points="76,196 188,168 244,84 132,112"
          fill="url(#para-fill)"
          stroke="#2dd4bf"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Eigenvector ray */}
        <line
          x1="44"
          y1="212"
          x2="316"
          y2="76"
          stroke="#fbbf24"
          strokeWidth="1.6"
          strokeDasharray="6 4"
          opacity="0.78"
        />
        {/* Ae1 & Ae2 vectors */}
        <line x1="76" y1="196" x2="184" y2="169" stroke="#fb7185" strokeWidth="3" strokeLinecap="round" markerEnd="url(#arr-crimson)" />
        <line x1="76" y1="196" x2="130" y2="116" stroke="#2dd4bf" strokeWidth="3" strokeLinecap="round" markerEnd="url(#arr-teal)" />
        {/* Eigenvector highlight */}
        <line x1="76" y1="196" x2="236" y2="116" stroke="#fbbf24" strokeWidth="2.6" strokeLinecap="round" markerEnd="url(#arr-amber)" />
        <circle cx="76" cy="196" r="4.5" fill="#f8fafc" stroke="#091022" strokeWidth="1.5" />
        {/* Crisp dark-glass pill labels */}
        <rect x="191" y="160" width="38" height="20" rx="6" fill="rgba(15,23,42,0.9)" stroke="rgba(251,113,133,0.65)" />
        <text x="210" y="174" textAnchor="middle" fill="#fda4af" fontSize="11.5" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
          Ae₁
        </text>
        <rect x="94" y="86" width="38" height="20" rx="6" fill="rgba(15,23,42,0.9)" stroke="rgba(45,212,191,0.65)" />
        <text x="113" y="100" textAnchor="middle" fill="#5eead4" fontSize="11.5" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
          Ae₂
        </text>
        <rect x="242" y="96" width="64" height="21" rx="6" fill="rgba(15,23,42,0.9)" stroke="rgba(251,191,36,0.65)" />
        <text x="274" y="110" textAnchor="middle" fill="#fde68a" fontSize="11.5" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
          Av = λv
        </text>
        <rect x="220" y="18" width="120" height="25" rx="7" fill="rgba(13,148,136,0.22)" stroke="#2dd4bf" />
        <text x="280" y="34.5" textAnchor="middle" fill="#99f6e4" fontSize="11.5" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
          |det A| = Area
        </text>
      </svg>

      <div className="space-y-2.5 border-t border-slate-700/80 pt-3">
        <div className="rounded-lg border border-cyan-500/25 bg-slate-900/75 px-3 py-2 text-xs leading-relaxed text-slate-200">
          <strong className="font-semibold text-cyan-300">
            {zh ? "教科書直覺：" : "Textbook Intuition: "}
          </strong>
          {zh
            ? "每個矩陣都是一個空間變換——直行是基底的落點，|det A| 是面積倍率，特徵向量是只伸縮不轉向的軸線。"
            : "Every matrix reshapes space: columns are basis images, |det A| scales area, and eigenvectors keep their direction."}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Link
            href="/vector?tab=centers"
            className="flex items-center justify-between rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25"
          >
            <span className="flex items-center gap-1.5">
              <Triangle size={14} />
              {zh ? "三角形四心" : "Triangle Centres"}
            </span>
            <ArrowUpRight size={14} />
          </Link>
          <Link
            href="/knowledge"
            className="flex items-center justify-between rounded-lg border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25"
          >
            <span className="flex items-center gap-1.5">
              <BookOpen size={14} />
              {zh ? "精選筆記庫" : "Concept Notes"}
            </span>
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const { lang } = useLanguage();
  const zh = lang === "zh";

  return (
    <div className="studio-page">
      <div className="studio-subbar">
        <div className="studio-title-inline">
          <h1>{zh ? "線性代數互動工作室" : "Linear Algebra Interactive Studio"}</h1>
          <p>
            {zh
              ? "選擇模組立即開始精確符號運算、幾何視覺化與逐步教科書推導"
              : "Pick a module for exact symbolic algebra, live geometry, and step-by-step derivations"}
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="rounded-md border border-border bg-card px-2.5 py-1 font-mono">
            {zh ? "分數 1/3 · 根式 √2 · 參數 k" : "Fractions 1/3 · Surds √2 · Parameter k"}
          </span>
        </div>
      </div>

      <div className="studio-split studio-split-narrow">
        <StudioHeroGraphic zh={zh} />

        <div className="studio-pane">
          <div className="studio-pane-header">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
              {zh ? "6 大互動教學模組" : "6 Interactive Modules"}
            </span>
            <Link
              href="/vector?tab=dse"
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:underline"
            >
              {zh ? "DSE 向量精選題組" : "DSE Vector Practice"}
              <ArrowUpRight size={13} />
            </Link>
          </div>

          <div className="studio-pane-scroll">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {STUDIO_MODULES.map((mod) => {
                const Icon = mod.icon;
                return (
                  <Link
                    key={mod.path}
                    href={mod.path}
                    className="group flex flex-col justify-between rounded-xl border border-border bg-[#fffefa] p-3.5 text-foreground no-underline shadow-[0_2px_8px_rgba(15,23,42,0.04)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
                    style={{ borderTop: `3px solid ${mod.accent}` }}
                  >
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg"
                          style={{ background: mod.bg, color: mod.accent }}
                        >
                          <Icon size={18} strokeWidth={2} aria-hidden="true" />
                        </span>
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                          style={{ background: mod.bg, color: mod.accent }}
                        >
                          {zh ? mod.tagZh : mod.tagEn}
                        </span>
                      </div>
                      <h2 className="mb-1 flex items-center justify-between text-[15px] font-bold leading-snug text-foreground group-hover:text-primary">
                        <span>{zh ? mod.zh : mod.en}</span>
                        <ArrowUpRight
                          size={15}
                          className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                        />
                      </h2>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {zh ? mod.subZh : mod.subEn}
                      </p>
                    </div>

                    <div
                      className="mt-3 overflow-x-auto rounded-lg border px-2.5 py-1.5 text-center"
                      style={{ background: mod.bg + "99", borderColor: mod.accent + "30" }}
                    >
                      <KatexRenderer latex={mod.latex} displayMode={false} />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
