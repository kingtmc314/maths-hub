import type { ReactNode } from "react";
import { Link } from "wouter";
import {
  BookOpen,
  Box,
  Calculator,
  CircleDot,
  Compass,
  Languages,
  MapPin,
  Ruler,
  Sigma,
  Triangle,
} from "lucide-react";
import KaTeXRenderer from "@/components/KaTeXRenderer";
import { useLang } from "@/contexts/LangContext";

const palette = {
  ink: "#0f172a",
  navy: "#1e293b",
  paper: "#f8fafc",
  card: "#ffffff",
  line: "#cbd5e1",
  cyan: "#0284c7",
  cyanSoft: "#e0f2fe",
  amber: "#b45309",
  amberSoft: "#fef3c7",
  green: "#047857",
  greenSoft: "#d1fae5",
  rose: "#be123c",
  roseSoft: "#ffe4e6",
  violet: "#6d28d9",
  violetSoft: "#ede9fe",
  muted: "#475569",
};

type Copy = {
  conditionTitle: string;
  conditionText: string;
  triangle: string;
  trig: string;
  heron: string;
  solid3d: string;
  coordinate: string;
  centers: string;
  triangleIntro: string;
  trigIntro: string;
  heronIntro: string;
  solid3dIntro: string;
  coordinateIntro: string;
  centersIntro: string;
  centerCards: Array<{ name: string; description: string; formula: string; note: string }>;
  centreRelationsTitle: string;
  centreRelations: Array<{ title: string; description: string; formula: string }>;
  notes: Array<string>;
  captions: {
    included: string;
    opposite: string;
    ssaNote: string;
    validTriangle: string;
    semiperimeter: string;
    consecutive: string;
    altitude: string;
    dihedral: string;
    linePlane: string;
    threePerp: string;
  };
};

const copy: Record<"zh" | "en", Copy> = {
  zh: {
    conditionTitle: "DSE 解題速查口訣",
    conditionText:
      "已知兩邊夾角 (SAS) → 先用餘弦定理；已知對邊對角 → 用正弦定理（SSA 記得檢查鈍角第二解 180° − θ！）；已知三邊 (SSS) → 海倫公式或餘弦定理；3D 立體 → 先找垂足與投影！",
    triangle: "三角形基礎與面積",
    trig: "正弦定理、餘弦定理與 SSA 兩解",
    heron: "海倫公式與外接／內切圓面積",
    solid3d: "立體幾何：體積、二面角、線面角與三垂線",
    coordinate: "座標幾何公式",
    centers: "三角形四心與歐拉線",
    triangleIntro: "設 a、b、c 分別為角 A、B、C 的對邊，面積為 Δ，高為 h。",
    trigIntro: "正弦定理配對「邊與對角」；餘弦定理用於 SAS 求對邊或 SSS 求角度。",
    heronIntro: "已知三邊 a、b、c 時，先算半周長 s，無須先求角即可直接求面積。",
    solid3dIntro: "立體三角核心是把 3D 問題降維成平面直角三角形或斜三角形。",
    coordinateIntro: "兩點 P(x₁, y₁)、Q(x₂, y₂) 之間的距離、中點與斜率公式。",
    centersIntro: "三角形四心（G、O、I、H）皆有精確定義；多邊形僅於圓內接／切線時有外心／內心。",
    centerCards: [
      {
        name: "重心（形心）G",
        description: "三條中線的交點，將每條中線由頂點起按 2:1 分割。",
        formula: "G=\\left(\\frac{x_1+x_2+x_3}{3},\\frac{y_1+y_2+y_3}{3}\\right),\\quad AG:GM=2:1",
        note: "中線交點",
      },
      {
        name: "外心 O",
        description: "三邊垂直平分線交點，到三頂點等距，即外接圓圓心。",
        formula: "OA=OB=OC=R,\\quad \\Delta=\\frac{abc}{4R}",
        note: "垂直平分線",
      },
      {
        name: "內心 I",
        description: "三內角平分線交點，到三邊距離相等，即內切圓圓心。",
        formula: "\\Delta=rs,\\quad s=\\frac{a+b+c}{2}",
        note: "角平分線",
      },
      {
        name: "垂心 H",
        description: "三條高的交點（鈍角三角形的 H 位於三角形外）。",
        formula: "AH\\perp BC,\\quad BH\\perp CA,\\quad CH\\perp AB",
        note: "三高交點",
      },
    ],
    centreRelationsTitle: "歐拉線與中心關係",
    centreRelations: [
      {
        title: "歐拉線（非正三角形）",
        description: "外心 O、重心 G 與垂心 H 共線，且 OG : GH = 1 : 2。",
        formula: "O,\\;G,\\;H\\text{ 共線},\\quad OG:GH=1:2",
      },
      {
        title: "九點圓圓心 N 與歐拉公式",
        description: "N 為 OH 中點，九點圓半徑為外接圓一半；OI² = R(R − 2r)。",
        formula: "ON=NH,\\quad R_9=\\frac{R}{2},\\quad OI^2=R(R-2r)",
      },
    ],
    notes: [
      "SAS（兩邊及夾角）→ 餘弦定理求第三邊，再用面積公式 ½ab sin C。",
      "SSA（兩邊及非夾角）→ 正弦定理求對角，同時檢查急性解 θ 與鈍角解 180° − θ 是否滿足內角和 < 180°。",
      "3D 二面角 → 找兩面交線，在兩面內各作交線的垂線；線面角 → 從端點作平面垂足 O，角即 ∠PAO。",
    ],
    captions: {
      included: "C 必須是 a 與 b 的夾角",
      opposite: "每條邊必須配對其對角",
      ssaNote: "當 a < b 且 A 為銳角時，可能出現兩組解 B₁ 與 B₂",
      validTriangle: "直角三角形畢氏定理",
      semiperimeter: "s 為半周長",
      consecutive: "距離、中點與垂直斜率條件",
      altitude: "h 為垂直高度",
      dihedral: "兩面法向量皆朝外時，內部二面角 φ = 180° − arccos(n₁·n₂)",
      linePlane: "線面交角為線方向與平面投影之夾角，θ ∈ [0°, 90°]",
      threePerp: "需先確認 A ∈ α 且 PO ⊥ α（O 為垂足）",
    },
  },
  en: {
    conditionTitle: "DSE Formula Selection Cheat Sheet",
    conditionText:
      "SAS (two sides & included angle) → Cosine Rule first; opposite side–angle pair → Sine Rule (always check the obtuse second branch 180° − θ in SSA!); SSS → Heron's Formula or Cosine Rule; 3D → drop perpendicular foot O first!",
    triangle: "Triangle Essentials & Area",
    trig: "Sine Rule, Cosine Rule & SSA Ambiguous Case",
    heron: "Heron's Formula & Circle Relations",
    solid3d: "3D Geometry: Volume, Dihedral, Line-Plane & Three Perp.",
    coordinate: "Coordinate Geometry",
    centers: "Four Triangle Centres & Euler Line",
    triangleIntro: "Sides a, b, c are opposite angles A, B, C; area is Δ and perpendicular altitude is h.",
    trigIntro: "Sine Rule pairs opposite sides & angles; Cosine Rule solves SAS for a side or SSS for an angle.",
    heronIntro: "With all three sides known, compute semiperimeter s first to obtain area directly.",
    solid3dIntro: "Reduce 3D angle problems to 2D right triangles via perpendicular feet and hinge edges.",
    coordinateIntro: "Distance, midpoint, and perpendicular slope relations for P(x₁, y₁) and Q(x₂, y₂).",
    centersIntro: "All four centres (G, O, I, H) are exact for triangles; for n > 3, O/I exist only for cyclic/tangential polygons.",
    centerCards: [
      {
        name: "Centroid G",
        description: "Intersection of the three medians; divides each median 2:1 from the vertex.",
        formula: "G=\\left(\\frac{x_1+x_2+x_3}{3},\\frac{y_1+y_2+y_3}{3}\\right),\\quad AG:GM=2:1",
        note: "Medians",
      },
      {
        name: "Circumcenter O",
        description: "Intersection of perpendicular bisectors; equidistant to all vertices.",
        formula: "OA=OB=OC=R,\\quad \\Delta=\\frac{abc}{4R}",
        note: "Perp. bisectors",
      },
      {
        name: "Incenter I",
        description: "Intersection of interior angle bisectors; equidistant to all sides.",
        formula: "\\Delta=rs,\\quad s=\\frac{a+b+c}{2}",
        note: "Angle bisectors",
      },
      {
        name: "Orthocenter H",
        description: "Intersection of the three altitudes (lies outside an obtuse triangle).",
        formula: "AH\\perp BC,\\quad BH\\perp CA,\\quad CH\\perp AB",
        note: "Altitudes",
      },
    ],
    centreRelationsTitle: "Euler Line & Centre Ratios",
    centreRelations: [
      {
        title: "Euler Line (Non-Equilateral Triangle)",
        description: "Circumcenter O, centroid G, and orthocenter H are collinear with OG : GH = 1 : 2.",
        formula: "O,\\;G,\\;H\\text{ collinear},\\quad OG:GH=1:2",
      },
      {
        title: "Nine-Point Centre N & Euler Relation",
        description: "N is the midpoint of OH with radius R/2; Euler's distance formula gives OI² = R(R − 2r).",
        formula: "ON=NH,\\quad R_9=\\frac{R}{2},\\quad OI^2=R(R-2r)",
      },
    ],
    notes: [
      "SAS → Cosine Rule for the opposite side, then Area = ½ab sin C.",
      "SSA → Sine Rule for the opposite angle; test BOTH acute B₁ and obtuse B₂ = 180° − B₁ against A + B < 180°.",
      "3D Dihedral → draw perpendiculars to the shared hinge edge inside each face; Line-Plane → drop foot O onto α.",
    ],
    captions: {
      included: "C must be the included angle between a and b",
      opposite: "Pair each side with its opposite angle",
      ssaNote: "When a < b and A is acute, both B₁ (acute) and B₂ (obtuse) may be valid",
      validTriangle: "Pythagoras' theorem for right triangles",
      semiperimeter: "s is the semiperimeter",
      consecutive: "Distance, midpoint & perpendicular slopes",
      altitude: "h is perpendicular height",
      dihedral: "With outward unit normals n₁, n₂, interior dihedral φ = 180° − arccos(n₁·n₂)",
      linePlane: "Angle between slant line and its projection on α, θ ∈ [0°, 90°]",
      threePerp: "Requires A ∈ α and PO ⊥ α (foot O on α)",
    },
  },
};

function Formula({ latex, note }: { latex: string; note?: string }) {
  return (
    <div
      className="rounded-lg border px-3 py-2"
      style={{ background: "#f8fafc", borderColor: "#e2e8f0" }}
    >
      <KaTeXRenderer
        latex={latex}
        block
        className="overflow-x-auto text-[0.9rem] text-[#0f172a]"
      />
      {note ? (
        <p className="mt-1 text-xs font-medium" style={{ color: palette.muted }}>
          {note}
        </p>
      ) : null}
    </div>
  );
}

function SectionCard({
  icon,
  accent,
  soft,
  title,
  intro,
  children,
}: {
  icon: ReactNode;
  accent: string;
  soft: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <section
      className="rounded-xl border p-4 shadow-xs"
      style={{ background: palette.card, borderColor: palette.line }}
    >
      <div className="mb-3 flex items-start gap-2.5">
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
          style={{ background: soft, color: accent }}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-bold leading-snug" style={{ color: palette.ink }}>
            {title}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed" style={{ color: palette.muted }}>
            {intro}
          </p>
        </div>
      </div>
      <div className="grid gap-2">{children}</div>
    </section>
  );
}

/** Embedded scrollable Formula Reference body (fits cleanly inside the 100dvh studio shell). */
export function FormulaReferenceContent() {
  const { lang } = useLang();
  const c = copy[lang];
  const isZh = lang === "zh";

  return (
    <div
      className="formula-reference flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-6"
      style={{ background: palette.paper, color: palette.ink }}
    >
      <div className="mx-auto max-w-6xl space-y-4 pb-6">
        {/* Compact DSE Intuition Callout */}
        <div
          className="flex items-start gap-3 rounded-xl border px-4 py-3"
          style={{ borderColor: "#f59e0b66", background: palette.amberSoft }}
        >
          <Ruler className="mt-0.5 shrink-0" size={18} style={{ color: palette.amber }} />
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: palette.amber }}>
              {c.conditionTitle}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed sm:text-[13px]" style={{ color: "#78350f" }}>
              {c.conditionText}
            </p>
          </div>
        </div>

        {/* Main 2-column formula grid */}
        <div className="grid gap-4 lg:grid-cols-2">
          <SectionCard
            icon={<Triangle size={17} />}
            accent={palette.cyan}
            soft={palette.cyanSoft}
            title={c.triangle}
            intro={c.triangleIntro}
          >
            <Formula latex={String.raw`A+B+C=180^\circ,\quad a^2+b^2=c^2`} note={c.captions.validTriangle} />
            <Formula latex={String.raw`\Delta=\frac{1}{2}bh=\frac{1}{2}ab\sin C`} note={c.captions.included} />
          </SectionCard>

          <SectionCard
            icon={<Calculator size={17} />}
            accent={palette.amber}
            soft={palette.amberSoft}
            title={c.trig}
            intro={c.trigIntro}
          >
            <Formula latex={String.raw`\frac{a}{\sin A}=\frac{b}{\sin B}=\frac{c}{\sin C}`} note={c.captions.opposite} />
            <Formula latex={String.raw`c^2=a^2+b^2-2ab\cos C,\quad \cos C=\frac{a^2+b^2-c^2}{2ab}`} note={c.captions.included} />
            <Formula latex={String.raw`\sin B=\frac{b\sin A}{a}\implies B_1=\sin^{-1}(\sin B),\; B_2=180^\circ-B_1`} note={c.captions.ssaNote} />
          </SectionCard>

          <SectionCard
            icon={<Box size={17} />}
            accent={palette.violet}
            soft={palette.violetSoft}
            title={c.solid3d}
            intro={c.solid3dIntro}
          >
            <Formula latex={String.raw`V_{\text{prism}}=\Delta h,\quad V_{\text{pyramid}}=\frac{1}{3}\Delta h`} note={c.captions.altitude} />
            <Formula latex={String.raw`\phi=180^\circ-\cos^{-1}(\hat{n}_1\cdot\hat{n}_2),\quad \tan\theta_{\text{oblique}}=\frac{h}{d}`} note={c.captions.dihedral} />
            <Formula latex={String.raw`\sin\theta=\frac{|\vec{\ell}\cdot\hat{n}|}{|\vec{\ell}||\hat{n}|},\quad PO\perp\alpha,\;OA\perp l \implies PA\perp l`} note={c.captions.threePerp} />
          </SectionCard>

          <div className="grid gap-4">
            <SectionCard
              icon={<Sigma size={17} />}
              accent={palette.green}
              soft={palette.greenSoft}
              title={c.heron}
              intro={c.heronIntro}
            >
              <Formula latex={String.raw`s=\frac{a+b+c}{2},\quad \Delta=\sqrt{s(s-a)(s-b)(s-c)}=\frac{abc}{4R}=rs`} note={c.captions.semiperimeter} />
            </SectionCard>

            <SectionCard
              icon={<MapPin size={17} />}
              accent={palette.rose}
              soft={palette.roseSoft}
              title={c.coordinate}
              intro={c.coordinateIntro}
            >
              <Formula latex={String.raw`PQ=\sqrt{(x_2-x_1)^2+(y_2-y_1)^2},\quad m_1m_2=-1\ (\perp)`} note={c.captions.consecutive} />
            </SectionCard>
          </div>
        </div>

        {/* Four Centres */}
        <SectionCard
          icon={<CircleDot size={17} />}
          accent={palette.cyan}
          soft={palette.cyanSoft}
          title={c.centers}
          intro={c.centersIntro}
        >
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {c.centerCards.map((centre, idx) => {
              const cardColors = [palette.amberSoft, palette.cyanSoft, palette.greenSoft, palette.roseSoft];
              const accents = [palette.amber, palette.cyan, palette.green, palette.rose];
              return (
                <article
                  key={centre.name}
                  className="rounded-lg border p-3"
                  style={{ background: cardColors[idx], borderColor: accents[idx] + "44" }}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold" style={{ color: palette.ink }}>
                      {centre.name}
                    </h3>
                    <span
                      className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-bold"
                      style={{ color: accents[idx] }}
                    >
                      {centre.note}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: palette.muted }}>
                    {centre.description}
                  </p>
                  <div className="mt-2 rounded bg-white/85 px-2 py-1.5">
                    <KaTeXRenderer latex={centre.formula} block className="overflow-x-auto text-xs" />
                  </div>
                </article>
              );
            })}
          </div>
          <div className="mt-2 grid gap-3 md:grid-cols-2">
            {c.centreRelations.map((rel) => (
              <article
                key={rel.title}
                className="rounded-lg border p-3"
                style={{ borderColor: "#e2e8f0", background: "#f8fafc" }}
              >
                <h4 className="text-xs font-bold" style={{ color: palette.ink }}>{rel.title}</h4>
                <p className="mt-0.5 text-xs" style={{ color: palette.muted }}>{rel.description}</p>
                <div className="mt-2 overflow-x-auto rounded px-2 py-1" style={{ background: palette.cyanSoft }}>
                  <KaTeXRenderer latex={rel.formula} block className="min-w-max text-xs" />
                </div>
              </article>
            ))}
          </div>
        </SectionCard>

        {/* Quick 3-step checklist */}
        <div
          className="rounded-xl border p-4"
          style={{ borderColor: palette.line, background: palette.card }}
        >
          <div className="mb-2 flex items-center gap-2">
            <BookOpen size={15} style={{ color: palette.cyan }} />
            <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: palette.ink }}>
              {isZh ? "作答快速檢查流程" : "Quick Exam Checklist"}
            </h3>
          </div>
          <ol className="grid gap-2.5 md:grid-cols-3">
            {c.notes.map((note, idx) => (
              <li
                key={idx}
                className="flex gap-2.5 rounded-lg border p-2.5 text-xs leading-relaxed"
                style={{ borderColor: "#e2e8f0", color: palette.muted, background: "#f8fafc" }}
              >
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ background: palette.navy }}
                >
                  {idx + 1}
                </span>
                <span>{note}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

/** Standalone /formula route using the exact same compact 48px studio header. */
export default function FormulaReference() {
  const { t, lang, setLang } = useLang();

  return (
    <div className="flex min-h-[100dvh] flex-col md:h-[100dvh] md:overflow-hidden" style={{ background: "#0b1120" }}>
      <header
        className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3"
        style={{ background: "#10182b", borderColor: "#223254" }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm font-black text-white"
            style={{ background: "linear-gradient(135deg, #38bdf8 0%, #2563eb 100%)" }}
          >
            <Compass size={16} />
          </div>
          <span className="truncate text-sm font-bold text-slate-100">{t.appTitle}</span>
        </div>

        <nav className="flex items-center gap-1 rounded-full border border-slate-700/80 bg-slate-900/80 p-0.5 text-xs font-semibold">
          <Link
            href="/"
            className="rounded-full px-3 py-1 text-slate-300 transition-colors hover:text-white"
          >
            {t.step1Label}
          </Link>
          <Link
            href="/solid"
            className="rounded-full px-3 py-1 text-slate-300 transition-colors hover:text-white"
          >
            {t.step2Label}
          </Link>
          <span className="rounded-full bg-emerald-400 px-3 py-1 font-bold text-slate-950">
            {t.formulaRefLabel}
          </span>
        </nav>

        <button
          type="button"
          onClick={() => setLang(lang === "zh" ? "en" : "zh")}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-600/80 bg-slate-800/70 px-2.5 text-xs font-bold text-sky-300 transition-colors hover:bg-slate-700"
        >
          <Languages size={14} />
          {t.langSwitch}
        </button>
      </header>

      <FormulaReferenceContent />
    </div>
  );
}
