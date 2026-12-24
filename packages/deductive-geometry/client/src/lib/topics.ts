export type TopicMeta = {
  slug: string;
  num: string;
  en: string;
  zh: string;
  nav: string;
  shortZh: string;
  shortEn: string;
  tagline: string;
  taglineEn: string;
  blurb: string;
  intuitionZh: string;
  intuitionEn: string;
  accent: string;
  accentHex: string;
  exam: string;
  examEn: string;
  theorem: {
    formula: string;
    formulaTex: string;
    body: string;
    bodyEn: string;
  };
  extra?: string;
  extraEn?: string;
  mistakes: string[];
  mistakesEn: string[];
};

export const TOPICS: TopicMeta[] = [
  {
    slug: "angles",
    num: "01",
    en: "Angles at a Point & on a Line",
    zh: "直線、點與角",
    nav: "Angles & Lines",
    shortZh: "點與角",
    shortEn: "Angles",
    tagline: "同頂角、直線鄰角、對頂角——三個最基本的理由，撐起整座幾何大廈。",
    taglineEn: "Angles at a point, adjacent angles on a line, and vertically opposite angles form the bedrock of proofs.",
    blurb:
      "由一點出發的三條射線、一條直線上的兩個鄰角，到兩線相交的對頂角，逐格拆開 360° 與 180° 的來源。",
    intuitionZh: "繞一點轉一圈是 360°（含優角也一樣），一直線平分半圈是 180°，剪刀交叉兩對面永遠張開同樣度數！",
    intuitionEn: "A full turn around a point is 360° (even with reflex angles), a straight line is 180°, and scissor blades open equally on opposite sides.",
    accent: "var(--coral)",
    accentHex: "#f4553d",
    exam: "初中基礎 · DSE 證明題最常用的三個理由",
    examEn: "Foundation · Most frequently cited opening reasons in HKDSE proofs",
    theorem: {
      formula: "a + b + c = 360°  ·  a + b = 180°  ·  a = b (vert. opp. ∠s)",
      formulaTex: "\\textcolor{#f4553d}{a} + \\textcolor{#2f4bf0}{b} + \\textcolor{#0f9f7f}{c} = 360^\\circ \\quad|\\quad \\textcolor{#f4553d}{a} + \\textcolor{#2f4bf0}{b} = 180^\\circ \\quad|\\quad \\textcolor{#f4553d}{a} = \\textcolor{#2f4bf0}{b}",
      body: "同頂角之和為 360°；直線上的鄰角互補（180°）；兩直線相交，對頂角相等。這三個理由幾乎出現在每一道幾何證明題的第一行。",
      bodyEn: "Angles around a point sum to 360°; adjacent angles on a straight line sum to 180°; vertically opposite angles between intersecting lines are equal.",
    },
    mistakes: [
      "把「同頂角」（∠s at a pt.，一周 360°）與「對頂角」（vert. opp. ∠s，兩線相交相等）混淆。",
      "未確認 A、O、B 三點共線，就貿然引用 adj. ∠s on st. line 為 180°。",
      "畫圖或計算同頂角時忽略大於 180° 的優角（reflex angle）。",
    ],
    mistakesEn: [
      "Confusing angles at a point (360° full turn) with vertically opposite angles (equal opposite pair).",
      "Using adj. ∠s on st. line without confirming that A, O, B are collinear.",
      "Forgetting that one angle at a point can be a reflex angle (> 180°).",
    ],
  },
  {
    slug: "parallel",
    num: "02",
    en: "Parallel Lines",
    zh: "平行線",
    nav: "Parallel Lines",
    shortZh: "平行線",
    shortEn: "Parallel",
    tagline: "同位角、內錯角、同旁內角：一條截線，三種角度看同一件事。",
    taglineEn: "Corresponding (F), alternate (Z), and interior (C) angles — three views of one transversal.",
    blurb:
      "把上方的角平移、把內錯角旋轉 180°，讓「相等」不再是背誦，而是看得見的重合。",
    intuitionZh: "視覺口訣：F 字形（同位角相等）、Z 字形（內錯角相等）、C/U 字形（同旁內角加埋 180°）。正向用「已知平行推角」，逆向用「角關係證平行」。",
    intuitionEn: "Visual cues: F = corresponding (equal), Z = alternate (equal), C = co-interior (sum 180°). Remember to cite the right direction (property vs. test)!",
    accent: "var(--blue)",
    accentHex: "#2f4bf0",
    exam: "初中基礎 · DSE 幾何證明的高頻考點",
    examEn: "High-frequency HKDSE Paper 1 & 2 proof reasoning",
    theorem: {
      formula: "AB ∥ CD ⟺ corr. ∠s equal ⟺ alt. ∠s equal ⟺ int. ∠s = 180°",
      formulaTex: "AB \\parallel CD \\iff \\text{corr. }\\angle\\text{s equal} \\iff \\text{alt. }\\angle\\text{s equal} \\iff \\text{int. }\\angle\\text{s} = 180^\\circ",
      body: "兩平行線被截線所截，同位角相等、內錯角相等、同旁內角互補。三個性質反過來，都可以用來判定兩線平行。",
      bodyEn: "When a transversal cuts parallel lines: corresponding angles are equal, alternate angles are equal, and interior angles on the same side are supplementary. All three converses prove parallelism.",
    },
    mistakes: [
      "把同位角（F 字形）與內錯角（Z 字形）的位置搞亂，或把同旁內角（C 字形）當成相等。",
      "引用平行線性質時漏寫哪兩條線平行（例如須寫明 AB ∥ CD）。",
      "混淆正定理（由平行推角）與逆定理（由角推平行：alt. ∠s equal ⇒ ∥）。",
    ],
    mistakesEn: [
      "Mixing up F-shape (corresponding), Z-shape (alternate), and C-shape (supplementary, not equal).",
      "Omitting which lines are parallel in the reason (must specify AB ∥ CD).",
      "Citing 'alt. ∠s, AB ∥ CD' when actually proving AB ∥ CD (should use the converse 'alt. ∠s equal').",
    ],
  },
  {
    slug: "triangle",
    num: "03",
    en: "Triangle",
    zh: "三角形",
    nav: "Triangle",
    shortZh: "三角形",
    shortEn: "Triangle",
    tagline: "把三個角搬到同一條直線上，a + b + c = 180° 就自己出現了。",
    taglineEn: "Move all three angles onto one straight line and a + b + c = 180° appears before your eyes.",
    blurb:
      "過頂點作平行線、延長一邊造外角、沿對稱軸對摺——三個經典構造，三次「原來如此」。",
    intuitionZh: "過頂點作平行底邊的輔助線，三個內角立刻排成平角 180°；外角直接等於「遠處那兩個內角相加」，比先求補角快一步！",
    intuitionEn: "A parallel line through one vertex lines up a + b + c = 180°. The exterior angle equals the sum of the two far interior angles—one step faster!",
    accent: "var(--mint)",
    accentHex: "#0f9f7f",
    exam: "初中基礎 · 外角定理與等腰三角形性質為 DSE 常考",
    examEn: "Core foundation · Exterior angle & isosceles properties appear every year",
    theorem: {
      formula: "a + b + c = 180°  ·  ext. ∠ = a + c  ·  AB = AC ⟺ ∠B = ∠C",
      formulaTex: "\\textcolor{#f4553d}{a} + \\textcolor{#2f4bf0}{b} + \\textcolor{#0f9f7f}{c} = 180^\\circ \\quad|\\quad x = a + c \\quad|\\quad AB = AC \\iff \\angle B = \\angle C",
      body: "三角形內角和為 a + b + c = 180°；任一外角等於兩個內對角之和；等腰三角形的兩底角相等，反之等角對等邊。",
      bodyEn: "Interior angles sum to a + b + c = 180°; an exterior angle equals the sum of the two opposite interior angles; equal sides face equal angles and vice versa.",
    },
    mistakes: [
      "外角定理誤用「相鄰」的內角，而非兩個「內對角」。",
      "等腰三角形把頂角與底角對調，或分不清 base ∠s, isos. Δ（邊→角）與 sides opp. equal ∠s（角→邊）。",
    ],
    mistakesEn: [
      "Adding the adjacent interior angle instead of the two opposite interior angles for ext. ∠ of Δ.",
      "Swapping base angles with the apex angle, or mixing up 'base ∠s, isos. Δ' vs 'sides opp. equal ∠s'.",
    ],
  },
  {
    slug: "congruent",
    num: "04",
    en: "Congruent Triangles",
    zh: "全等三角形",
    nav: "Congruent",
    shortZh: "全等",
    shortEn: "Congruent",
    tagline: "五個判定條件，一個核心問題：最少要知道多少，才能肯定兩個三角形完全一樣？",
    taglineEn: "Five congruence tests — and why SSA fails with 0, 1, or 2 possible triangles.",
    blurb:
      "SSS、SAS、ASA、AAS、RHS 逐個貼合驗證，再用 SSA 的 0/1/2 解動態反例說明為何它不在名單上。",
    intuitionZh: "全等就是「剪下來能完全疊合」。SAS 的角必須夾在兩邊中間；若角不在中間（SSA），畫圓會與射線交出兩個點，變成兩個完全不同的三角形！",
    intuitionEn: "Congruence means exact cut-out overlap. In SAS the angle MUST sit between the two sides; otherwise (SSA) a circle hits the ray twice!",
    accent: "var(--violet)",
    accentHex: "#7c3aed",
    exam: "DSE 必考 · 證明題的核心工具（留意 SSA 陷阱與頂點對應次序）",
    examEn: "HKDSE essential · Watch out for the SSA trap and vertex correspondence order",
    theorem: {
      formula: "△ABC ≅ △DEF  ⇐  SSS · SAS · ASA · AAS · RHS  (NOT SSA / AAA)",
      formulaTex: "\\triangle ABC \\cong \\triangle DEF \\iff \\text{SSS, SAS, ASA, AAS, or RHS} \\quad (\\text{SSA } \\times)",
      body: "五個判定條件中，SAS 的角必須是兩邊的夾角，RHS 必須先有直角且已知斜邊與一股。全等後對應邊、對應角完全相等。",
      bodyEn: "Among the five tests, SAS requires the included angle and RHS requires a right angle, hypotenuse, and leg. SSA fails whenever h < r < AC.",
    },
    mistakes: [
      "誤把「兩邊及非夾角（SSA）」當成 SAS！當 h < r < AC 時會有 2 個不全等的三角形。",
      "兩個直角三角形若已知的是「兩條直角邊（兩股）+ 夾直角」，應寫 SAS 而非 RHS。",
      "寫全等記號時頂點次序未對應：△ABC ≅ △DEF 規定 A↔D、B↔E、C↔F。",
    ],
    mistakesEn: [
      "Treating SSA (non-included angle) as SAS—when h < r < AC there are two distinct triangles!",
      "Citing RHS when two legs and the included 90° angle are given (that's SAS!).",
      "Writing vertices out of corresponding order in △ABC ≅ △DEF.",
    ],
  },
  {
    slug: "similar",
    num: "05",
    en: "Similar Triangles",
    zh: "相似三角形",
    nav: "Similar",
    shortZh: "相似",
    shortEn: "Similar",
    tagline: "形狀不變、大小可放大或縮小；邊長按 k 縮放，面積卻按 k² 變化。",
    taglineEn: "Same shape under enlargement or reduction: lengths scale by k, areas scale by k².",
    blurb:
      "由 AAA 到三邊成比例（最簡分數比），再走進面積比與中點定理，理解「比例」如何貫穿整個課題。",
    intuitionZh: "把相似比寫成最簡分數（如 5/7，不要留小數分母！）：長度比 = k，面積比 = k²，立體體積比 = k³，口訣「一維 k、二維 k²、三維 k³」。",
    intuitionEn: "Write scale factors as exact reduced fractions (e.g. 5/7): 1D length scales by k, 2D area by k², and 3D volume by k³.",
    accent: "var(--amber)",
    accentHex: "#e09a2d",
    exam: "DSE 高頻 · 常與面積比 k²、立體體積比 k³ 及中點定理結合",
    examEn: "HKDSE top priority · Often paired with area ratio k², volume ratio k³, and mid-point theorem",
    theorem: {
      formula: "AB/DE = BC/EF = CA/FD = 1/k  ·  Area ratio = k²  ·  Vol ratio = k³",
      formulaTex: "\\frac{AB}{DE} = \\frac{BC}{EF} = \\frac{CA}{FD} \\quad|\\quad \\frac{A_2}{A_1} = k^2 \\quad|\\quad \\frac{V_2}{V_1} = k^3",
      body: "三個角相等（AAA）、三邊成比例、兩邊成比例且夾角相等，均可判定相似；對應邊比為 k（可縮小 k < 1 或放大 k > 1），面積比為 k²，體積比為 k³。",
      bodyEn: "AAA, 3 sides proportional, or 2 sides proportional with equal included angle prove similarity. Works for both reduction (k < 1) and enlargement (k > 1).",
    },
    mistakes: [
      "忘記平方或立方：直接把邊長比 k 當成面積比（應為 k²），或把面積比開方漏寫。",
      "對應邊沒有按頂點次序配對，把分子分母倒反，或留下未約簡的小數比（如 1/1.4，應約為 5/7）。",
      "把「同高三角形面積比 = 底邊比（非平方！）」與「相似三角形面積比 = k²」搞混。",
    ],
    mistakesEn: [
      "Forgetting to square k for areas (k²) or cube k for volumes (k³).",
      "Mismatching corresponding sides or leaving decimals in fractions (write 5/7, not 1/1.4).",
      "Confusing same-height triangles (area ratio = base ratio) with similar triangles (area ratio = k²).",
    ],
  },
  {
    slug: "centres",
    num: "06",
    en: "Four Centres of a Triangle",
    zh: "三角形四心",
    nav: "Four Centres",
    shortZh: "四心",
    shortEn: "Centres",
    tagline: "中線、垂直平分線、角平分線、高——四組線，四個心，各有各的等距故事。",
    taglineEn: "Medians (G), perpendicular bisectors (O), angle bisectors (I), altitudes (H).",
    blurb:
      "同一個三角形，四種構造，四個交點；最後把 O、G、H 排成一條 Euler line（額外知識）。",
    intuitionZh: "超強記憶法：「重中二比一（G 中線 2:1）」、「外垂等頂距（O 垂直平分線到頂點）」、「內角等邊距（I 角平分線到三邊）」、「垂高交一點（H 三高，鈍角在外面）」。",
    intuitionEn: "Quick mnemonic: Centroid G = medians (2:1, always inside); Circumcentre O = perp. bisectors (to vertices); Incentre I = angle bisectors (to sides, always inside); Orthocentre H = altitudes.",
    accent: "var(--coral)",
    accentHex: "#e11d48",
    exam: "DSE 必考（Paper 2 坐標＋四心常客）· Euler line 屬額外知識",
    examEn: "HKDSE Paper 2 favourite (often with coordinates) · Euler line is enrichment",
    theorem: {
      formula: "G: 2:1 · O: OA=OB=OC · I: dist to sides equal · H: altitudes",
      formulaTex: "G: \\; AG:GD = 2:1 \\quad|\\quad O: \\; OA=OB=OC \\quad|\\quad I: \\; IP=IQ=IR \\quad|\\quad H: \\; \\text{altitudes}",
      body: "重心 G（三中線交點，分中線 2 : 1）、外心 O（三垂直平分線交點，到三頂點等距）、內心 I（三角平分線交點，到三邊等距）、垂心 H（三高交點）。",
      bodyEn: "Centroid G divides medians 2:1; Circumcentre O is equidistant from vertices; Incentre I is equidistant from sides; Orthocentre H is the concurrency of altitudes.",
    },
    extra:
      "歐拉線（Euler line）：O、G、H 三點共線，且 OG : GH = 1 : 2。此性質不在 DSE 必修課程內，標示為額外知識。",
    extraEn:
      "Euler line (enrichment, outside HKDSE compulsory syllabus): O, G, H are collinear with OG : GH = 1 : 2.",
    mistakes: [
      "把外心（到頂點等距，垂直平分線）與內心（到三邊等距，角平分線）完全對調。",
      "以為四心全都在三角形內：鈍角三角形的「外心 O」與「垂心 H」均在三角形外部！",
      "直角三角形特例記錯：外心在斜邊中點，垂心就在直角頂點。",
    ],
    mistakesEn: [
      "Swapping circumcentre (equidistant to vertices) with incentre (equidistant to sides).",
      "Assuming all four centres lie inside the triangle—O and H lie OUTSIDE obtuse triangles!",
      "Forgetting right-triangle shortcuts: O is the hypotenuse midpoint, H is the right-angle vertex.",
    ],
  },
  {
    slug: "parallelogram",
    num: "07",
    en: "Parallelogram",
    zh: "平行四邊形",
    nav: "Parallelogram",
    shortZh: "平行四邊",
    shortEn: "Parall.",
    tagline: "一條對角線，把平行四邊形切成兩個全等三角形——所有性質由此而來。",
    taglineEn: "One diagonal splits a parallelogram into two congruent triangles, unlocking every property.",
    blurb:
      "對邊、對角、對角線，三組性質都可以用 ASA 證明；反過來，四組條件也能判定平行四邊形。",
    intuitionZh: "只要記得「連對角線 → 兩對內錯角 → ASA 全等」，平行四邊形的對邊相等、對角相等、對角線互相平分就能自己推出來！",
    intuitionEn: "Draw a diagonal, spot two pairs of Z-alternate angles, get ASA congruence—all three properties drop out automatically!",
    accent: "var(--mint)",
    accentHex: "#0d9488",
    exam: "DSE 常考 · 「性質」與「判定條件」必須分清",
    examEn: "HKDSE staple · Distinguish properties from tests for a parallelogram",
    theorem: {
      formula: "opp. sides equal · opp. ∠s equal · diagonals bisect each other",
      formulaTex: "AB = DC,\\; BC = AD \\quad|\\quad \\angle A = \\angle C,\\; \\angle B = \\angle D \\quad|\\quad AM = MC,\\; BM = MD",
      body: "平行四邊形的對邊相等、對角相等、對角線互相平分。反過來，四組判定條件（兩組對邊等、兩組對角等、對角線互平分、一組對邊相等且平行）任一成立皆可證為平行四邊形。",
      bodyEn: "Opposite sides are equal, opposite angles are equal, and diagonals bisect each other. Each converse—plus one pair of opposite sides both equal and parallel—proves a parallelogram.",
    },
    mistakes: [
      "只證「一組對邊相等」而沒證「同一組對邊平行」（若一組等、另一組平行，可能是等腰梯形！）。",
      "誤把「對角線相等」或「對角線垂直」當成一般平行四邊形的性質（那分別是矩形、菱形獨有）。",
    ],
    mistakesEn: [
      "Proving one pair of opposite sides equal and the OTHER pair parallel (that could be an isosceles trapezium!).",
      "Assuming diagonals are equal (rectangle only) or perpendicular (rhombus/kite).",
    ],
  },
  {
    slug: "quadrilaterals",
    num: "08",
    en: "Other Quadrilaterals",
    zh: "其他四邊形",
    nav: "Quadrilaterals",
    shortZh: "四邊形",
    shortEn: "Quads",
    tagline: "矩形、菱形、箏形：對角線的脾氣，決定了四邊形的性格。",
    taglineEn: "Rectangle, rhombus, square, and kite — diagonal behaviour defines each family.",
    blurb:
      "矩形對角線相等、菱形對角線垂直且平分對角、箏形對角線垂直且一條平分另一條。",
    intuitionZh: "用對角線一秒分類：互相平分 = 平行四邊形；再加「相等」= 矩形；改加「垂直」= 菱形；「相等 + 垂直」兩者都有 = 正方形！",
    intuitionEn: "Classify by diagonals: bisect each other → parallelogram; + equal → rectangle; + perpendicular → rhombus; both → square!",
    accent: "var(--violet)",
    accentHex: "#4f46e5",
    exam: "初中基礎 · 與平行四邊形性質與對角線特質一併溫習",
    examEn: "Revise side-by-side with parallelogram diagonal tests",
    theorem: {
      formula: "rectangle: AC = BD  ·  rhombus: AC ⊥ BD  ·  kite: AC ⊥ BD",
      formulaTex: "\\text{Rect: } AC = BD \\quad|\\quad \\text{Rhombus: } AC \\perp BD \\text{ (bisect }\\angle\\text{s)} \\quad|\\quad \\text{Kite: } AC \\perp BD",
      body: "矩形對角線相等且互相平分；菱形四邊相等，對角線互相垂直平分且平分對角；箏形有兩對鄰邊相等，對角線垂直且對稱軸平分另一條對角線。",
      bodyEn: "Rectangles have equal bisecting diagonals; rhombuses have perpendicular bisecting diagonals that bisect angles; kites have perpendicular diagonals with one bisected.",
    },
    mistakes: [
      "以為菱形的對角線相等（只有矩形與正方形的對角線相等）。",
      "以為矩形的對角線平分內角（只有菱形與正方形才平分內角）。",
      "把箏形當成平行四邊形：箏形只有一對對角相等，且對邊不一定平行。",
    ],
    mistakesEn: [
      "Assuming a rhombus has equal diagonals (only rectangles and squares do).",
      "Assuming a rectangle's diagonals bisect its 90° corners (only rhombuses and squares do).",
      "Treating a kite as a parallelogram (a kite only has one pair of equal opposite angles).",
    ],
  },
  {
    slug: "polygon",
    num: "09",
    en: "Convex Polygon",
    zh: "凸多邊形",
    nav: "Polygon",
    shortZh: "多邊形",
    shortEn: "Polygon",
    tagline: "從一個頂點拉對角線，n 邊形變成 n − 2 個三角形；外角和永遠是 360°。",
    taglineEn: "Triangulate any convex n-gon into (n − 2) triangles; exterior angles always sum to 360°.",
    blurb:
      "三角剖分推內角和、沿邊行走推外角和，再用任意 n 邊形實驗室與反推邊數計算器掌握 DSE 必考計算。",
    intuitionZh: "「總和」公式（內角和 (n−2)×180°、外角和 360°）對**所有凸多邊形**皆成立；只有除以 n 求「單一內角／外角」才要求是**正多邊形**！反推邊數先找外角最快捷。",
    intuitionEn: "Sum formulas ((n−2)×180° and 360°) hold for ALL convex n-gons; dividing by n for each angle requires a REGULAR polygon. Always use 360° ÷ exterior angle to invert n!",
    accent: "var(--blue)",
    accentHex: "#2f4bf0",
    exam: "DSE Paper 2 必考短題 · 正 n 邊形角度反推與對稱軸數目",
    examEn: "HKDSE Paper 2 guaranteed MC · Inverse regular n-gon solving & symmetry",
    theorem: {
      formula: "int. sum = (n − 2)×180°  ·  ext. sum = 360°  ·  regular: 360°/n",
      formulaTex: "\\text{Int. sum} = (n - 2)\\times 180^\\circ \\quad|\\quad \\text{Ext. sum} = 360^\\circ \\quad|\\quad \\text{Regular: } \\theta_{\\text{ext}} = \\frac{360^\\circ}{n}",
      body: "任意凸 n 邊形的內角和為 (n − 2) × 180°，外角和恆為 360°。僅正 n 邊形的每個內角相等為 (n − 2) × 180° / n，每個外角相等為 360° / n。",
      bodyEn: "For any convex n-gon: interior sum = (n − 2)×180°, exterior sum = 360°. For regular n-gons ONLY: each interior = (n − 2)×180°/n and each exterior = 360°/n.",
    },
    mistakes: [
      "把內角和的 (n − 2) 錯寫成 (n − 3)（從一頂點出發的對角線數目才是 n − 3）。",
      "誤以為每個內角 = (n−2)×180°/n 適用於不規則多邊形（只有「正多邊形」各內角才相等！）。",
      "反推邊數時忘記檢驗 n 是否為 ≥ 3 的正整數（例如內角 130° 得外角 50°，360÷50 = 7.2 非整數，故無此正多邊形！）。",
    ],
    mistakesEn: [
      "Writing (n − 3) × 180° instead of (n − 2) × 180°.",
      "Dividing angle sums by n for non-regular polygons (equal angles apply to REGULAR polygons only!).",
      "Forgetting to verify n is an integer ≥ 3 when inverting (e.g. 130° interior gives n = 36/5 = 7.2 — impossible!).",
    ],
  },
];

export const topicBySlug = (slug: string): TopicMeta | undefined =>
  TOPICS.find((t) => t.slug === slug);

export const topicIndex = (slug: string): number => TOPICS.findIndex((t) => t.slug === slug);
