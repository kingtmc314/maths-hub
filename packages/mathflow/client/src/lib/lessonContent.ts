import {
  MATH_SCALE,
  computeInscribedAngleGeometry,
  computeOddSumMetrics,
  computePythagorasMetrics,
  computeSimsonGeometry,
  computeSumOfSquaresMetrics,
  computeTriangleGeometry,
  classifyTriangle,
  fmt,
  fmtFixed,
  type InscribedAngles,
  type Lang,
  type TriangleVertices,
} from "./mathGeometry";

export type TopicId =
  | "triangle"
  | "pythagoras"
  | "squares"
  | "odd"
  | "nine"
  | "simson"
  | "midline"
  | "inscribed";

export type StepContent = {
  title: string;
  description: string; // Supports inline $...$ tokens rendered via memoized Latex
  formula: string; // Color-coded display KaTeX
  insight: string; // Plain-language intuition tip (supports inline $...$)
};

export type ProofBlock = {
  summary: string;
  items: Array<{ type: "text"; value: string } | { type: "math"; value: string }>;
};

export type TopicMeta = {
  id: TopicId;
  index: string;
  shortTitle: Record<Lang, string>;
  title: Record<Lang, string>;
  enSub: string;
  category: Record<Lang, string>;
  stepCount: number;
};

export const TOPICS: TopicMeta[] = [
  {
    id: "triangle",
    index: "01",
    shortTitle: { zh: "四心與歐拉線", en: "Euler Line" },
    title: { zh: "三角形的四心與歐拉線", en: "Four Centers & Euler Line" },
    enSub: "TRIANGLE CENTERS & EULER LINE",
    category: { zh: "平面幾何", en: "Geometry" },
    stepCount: 5,
  },
  {
    id: "pythagoras",
    index: "02",
    shortTitle: { zh: "勾股定理", en: "Pythagoras" },
    title: { zh: "勾股定理（面積重排證明）", en: "Pythagorean Theorem" },
    enSub: "PYTHAGOREAN THEOREM",
    category: { zh: "面積證明", en: "Area Proof" },
    stepCount: 4,
  },
  {
    id: "squares",
    index: "03",
    shortTitle: { zh: "完全平方", en: "(a+b)²" },
    title: { zh: "完全平方公式 (a + b)²", en: "Square of a Sum (a + b)²" },
    enSub: "SQUARE OF A SUM",
    category: { zh: "代數幾何", en: "Algebra × Geo" },
    stepCount: 4,
  },
  {
    id: "odd",
    index: "04",
    shortTitle: { zh: "奇數的和", en: "Odd Sums" },
    title: { zh: "奇數的和 = n²", en: "Sum of Odd Numbers" },
    enSub: "SUM OF ODD NUMBERS",
    category: { zh: "數列圖證", en: "Series Proof" },
    stepCount: 4,
  },
  {
    id: "nine",
    index: "05",
    shortTitle: { zh: "九點圓", en: "Nine-Point" },
    title: { zh: "九點圓定理", en: "The Nine-Point Circle" },
    enSub: "NINE-POINT CIRCLE",
    category: { zh: "平面幾何", en: "Geometry" },
    stepCount: 4,
  },
  {
    id: "simson",
    index: "06",
    shortTitle: { zh: "西姆松線", en: "Simson Line" },
    title: { zh: "西姆松線定理", en: "The Simson Line" },
    enSub: "SIMSON LINE",
    category: { zh: "共線幾何", en: "Collinearity" },
    stepCount: 4,
  },
  {
    id: "midline",
    index: "07",
    shortTitle: { zh: "中位線", en: "Midsegment" },
    title: { zh: "三角形中位線定理", en: "Triangle Midsegment" },
    enSub: "TRIANGLE MIDSEGMENT",
    category: { zh: "相似幾何", en: "Similarity" },
    stepCount: 4,
  },
  {
    id: "inscribed",
    index: "08",
    shortTitle: { zh: "圓周角", en: "Inscribed ∠" },
    title: { zh: "圓周角與圓心角定理", en: "Inscribed Angle Theorem" },
    enSub: "INSCRIBED ANGLE THEOREM",
    category: { zh: "圓的幾何", en: "Circle Geo" },
    stepCount: 4,
  },
];

export type LessonParams = {
  lang: Lang;
  vertices: TriangleVertices;
  simsonAngle: number;
  inscribedAngles: InscribedAngles;
  pythA: number;
  pythB: number;
  sqA: number;
  sqB: number;
  oddN: number;
};

export function getDynamicSteps(topicId: TopicId, p: LessonParams): StepContent[] {
  const { lang } = p;
  const zh = lang === "zh";

  if (topicId === "triangle") {
    const g = computeTriangleGeometry(p.vertices);
    const kind = classifyTriangle(p.vertices);
    const eq = kind === "equilateral";
    const og = fmtFixed(g.distOG / MATH_SCALE, 2);
    const gh = fmtFixed(g.distGH / MATH_SCALE, 2);
    const rStr = fmtFixed(g.inradius / MATH_SCALE, 2);
    const RStr = fmtFixed(g.circumradius / MATH_SCALE, 2);

    const step4: StepContent = eq
      ? {
          title: zh ? "特殊情況：四心重合" : "Special Case: All Four Centers Coincide",
          description: zh
            ? "正三角形的三邊完全對稱，因此重心 $G$、內心 $I$、外心 $O$ 與垂心 $H$ 全部重合於同一點！"
            : "In an equilateral triangle, full symmetry forces Centroid $G$, Incenter $I$, Circumcenter $O$, and Orthocenter $H$ to merge into one point.",
          formula: "\\color{#2563eb}{G} = \\color{#059669}{I} = \\color{#d97706}{O} = \\color{#e11d48}{H}",
          insight: zh
            ? "此時 $GH = OG = 0$，歐拉線有無窮多條。試著拖曳任一頂點打破對稱，立刻看見 $O, G, H$ 拉開成 $2\\colon 1$！"
            : "Here $GH = OG = 0$, so the Euler line is indeterminate. Drag any vertex slightly to break symmetry and watch $O, G, H$ separate in a $2\\colon 1$ ratio!",
        }
      : {
          title: zh ? "歐拉線：O、G、H 三點共線" : "The Euler Line: O, G, H Are Collinear",
          description: zh
            ? `對任何非正三角形，外心 $O$、重心 $G$ 與垂心 $H$ 必然共線，且 $G$ 恆位於 $O$ 與 $H$ 之間（目前 $GH = ${gh}$，$OG = ${og}$）。`
            : `For every non-equilateral triangle, Circumcenter $O$, Centroid $G$, and Orthocenter $H$ are always collinear with $G$ between $O$ and $H$ (currently $GH = ${gh}$, $OG = ${og}$).`,
          formula: zh
            ? "\\color{#e11d48}{H},\\ \\color{#2563eb}{G},\\ \\color{#d97706}{O}\\ \\text{共線},\\quad \\color{#7c3aed}{\\overrightarrow{GH} = 2\\overrightarrow{OG}},\\quad GH\\colon OG = 2\\colon 1"
            : "\\color{#e11d48}{H},\\ \\color{#2563eb}{G},\\ \\color{#d97706}{O}\\ \\text{collinear},\\quad \\color{#7c3aed}{\\overrightarrow{GH} = 2\\overrightarrow{OG}},\\quad GH\\colon OG = 2\\colon 1",
          insight: zh
            ? "把三角形想像成質地均勻的木板：無論怎麼拉扯頂點，垂心永遠站在重心的另一側，距離恰好是外心到重心的 2 倍。內心 $I$ 一般不在這條線上（除非等腰）。"
            : "No matter how you drag the vertices, $H$ always lies opposite $O$ across $G$ at exactly twice the distance. The incenter $I$ generally stays off this line unless the triangle is isosceles.",
        };

    return [
      {
        title: zh ? "重心 G：三條中線的交點" : "Centroid G: Intersection of Medians",
        description: zh
          ? "連接每個頂點與對邊中點得到三條中線，交於藍色重心 $G$（$M$ 為邊 $BC$ 中點）。"
          : "Connecting each vertex to the opposite side's midpoint creates three medians meeting at the blue Centroid $G$ ($M$ is the midpoint of $BC$).",
        formula: "\\color{#2563eb}{G = \\frac{A + B + C}{3}},\\qquad \\color{#2563eb}{AG\\colon GM = 2\\colon 1}",
        insight: zh
          ? "重心就是三角形薄片的物理平衡點，永遠落在三角形內部，且把每條中線精準分為 $2\\colon 1$。"
          : "The centroid is the triangle's physical center of mass. It always lies inside the triangle and divides every median in a $2\\colon 1$ ratio.",
      },
      {
        title: zh ? "內心 I：三條角平分線的交點" : "Incenter I: Intersection of Angle Bisectors",
        description: zh
          ? `三條內角平分線交於綠色內心 $I$，它到三邊的垂直距離皆相等（目前內切圓半徑 $r = ${rStr}$）。`
          : `The three angle bisectors meet at the emerald Incenter $I$, equidistant from all three sides (current inradius $r = ${rStr}$).`,
        formula: "\\color{#059669}{d(I, AB) = d(I, BC) = d(I, CA) = r = " + rStr + "}",
        insight: zh
          ? "內切圓緊貼三條邊，是能塞進三角形裡最大的圓；內心 $I$ 永遠在三角形內部。"
          : "The incircle is the largest circle fitting inside the triangle, tangent to all three sides. Incenter $I$ always remains inside.",
      },
      {
        title: zh ? "外心 O：三條垂直平分線的交點" : "Circumcenter O: Perpendicular Bisectors",
        description: zh
          ? `三邊中垂線交於橙色外心 $O$，外接圓通過三個頂點（目前外接圓半徑 $R = ${RStr}$）。`
          : `The three perpendicular bisectors meet at the amber Circumcenter $O$, equidistant from all three vertices (current circumradius $R = ${RStr}$).`,
        formula: "\\color{#d97706}{OA = OB = OC = R = " + RStr + "}",
        insight: zh
          ? "外心的位置會隨形狀改變：銳角三角形在內部、直角三角形剛好在斜邊中點、鈍角三角形會跑到外部！"
          : "Watch $O$ move with shape: inside for acute, exactly on the hypotenuse midpoint for right, and outside for obtuse triangles!",
      },
      {
        title: zh ? "垂心 H：三條高線的交點" : "Orthocenter H: Intersection of Altitudes",
        description: zh
          ? "從各頂點向對邊所在直線作垂線（高線），三條高線相交於洋紅色垂心 $H$。"
          : "Dropping perpendiculars (altitudes) from each vertex to the opposite side line produces the crimson Orthocenter $H$.",
        formula: "\\color{#e11d48}{AH\\perp BC,\\quad BH\\perp CA,\\quad CH\\perp AB}",
        insight: zh
          ? "鈍角三角形的高線需要延長對邊才能相交，因此 $H$ 會飛出三角形外部；直角三角形的 $H$ 則直接重合於直角頂點。"
          : "In obtuse triangles, altitudes meet on side extensions outside the triangle; in right triangles, $H$ sits directly on the right-angle vertex.",
      },
      step4,
    ];
  }

  if (topicId === "pythagoras") {
    const m = computePythagorasMetrics(p.pythA, p.pythB);
    return [
      {
        title: zh ? "認識直角三角形的三邊" : "Start with a Right Triangle",
        description: zh
          ? `設定兩條直角邊 $a = ${m.a}$、$b = ${m.b}$，斜邊長為 $c = ${m.cLatex}$。我們要直觀證明三邊平方的必然關係。`
          : `Set legs $a = ${m.a}$ and $b = ${m.b}$, giving hypotenuse $c = ${m.cLatex}$. Let's see visually why their squares always balance.`,
        formula: `\\color{#2563eb}{a = ${m.a}},\\quad \\color{#d97706}{b = ${m.b}},\\quad \\color{#7c3aed}{c = ${m.cLatex}}`,
        insight: zh
          ? "試著拖動下方 $a$、$b$ 滑桿或點選 HKDSE 常用比例 $(3,4,5)$、$(6,8,10)$、$(1,1,\\sqrt{2})$，圖形與公式會同步更新！"
          : "Adjust sliders $a$ and $b$ or tap classic presets like $(3,4,5)$, $(6,8,10)$, and $(1,1,\\sqrt{2})$ — every tile and equation updates live!",
      },
      {
        title: zh ? "四個全等三角形圍出 c²" : "Frame the Tilted c² Square",
        description: zh
          ? `將四個完全相同的直角三角形排進邊長 $a+b = ${m.outerSide}$ 的大正方形中，中央自然圍出邊長為 $c$ 的紫色正方形。`
          : `Place four congruent copies inside a large square of side $a+b = ${m.outerSide}$. Their hypotenuses bound a central violet square of area $c^2$.`,
        formula: `(\\color{#2563eb}{${m.a}} + \\color{#d97706}{${m.b}})^2 = \\color{#e11d48}{4\\cdot\\frac{${m.a}\\cdot ${m.b}}{2}} + \\color{#7c3aed}{c^2}`,
        insight: zh
          ? `四個直角三角形的總面積是 $2ab = ${m.fourTrianglesArea}$，加上中間的 $c^2 = ${m.c2}$，剛好填滿總面積 $${m.outerArea}$。`
          : `The four triangles cover $2ab = ${m.fourTrianglesArea}$, plus the central $c^2 = ${m.c2}$, exactly filling the $${m.outerArea}$ frame.`,
      },
      {
        title: zh ? "比較同一外框的總面積" : "Compare Total Area Inside the Frame",
        description: zh
          ? `大正方形面積為 $(a+b)^2 = ${m.outerArea}$。只要把這 4 個三角形在框內平移重新擺放，空白處的總面積永遠不變！`
          : `Total frame area is $(a+b)^2 = ${m.outerArea}$. If we merely slide the 4 triangles inside the same frame, the remaining empty area cannot change!`,
        formula: `\\color{#2563eb}{${m.a}^2} + \\color{#e11d48}{2(${m.a})(${m.b})} + \\color{#d97706}{${m.b}^2} = \\color{#e11d48}{2(${m.a})(${m.b})} + \\color{#7c3aed}{${m.c2}}`,
        insight: zh
          ? "不用任何繁雜代數技巧——「相同大框扣掉四塊相同的三角形，剩下的面積必然相等」。"
          : "No heavy algebra needed: same outer box minus the exact same four triangles must leave the exact same empty area.",
      },
      {
        title: zh ? "平移重排：看見 a² + b² = c²" : "Slide & Rearrange: See a² + b² = c²",
        description: zh
          ? `四個三角形平移組成兩個 $a\\times b$ 長方形，空出來的恰好是藍色 $a^2 = ${m.a2}$ 與橙色 $b^2 = ${m.b2}$，它們的和必等於 $c^2 = ${m.c2}$！`
          : `Sliding the four triangles into two $a\\times b$ rectangles reveals two crisp empty squares: blue $a^2 = ${m.a2}$ and amber $b^2 = ${m.b2}$, whose sum equals $c^2 = ${m.c2}$!`,
        formula: `\\color{#2563eb}{${m.a}^2} + \\color{#d97706}{${m.b}^2} = \\color{#7c3aed}{${m.c2}} \\quad\\Longleftrightarrow\\quad \\color{#2563eb}{a^2} + \\color{#d97706}{b^2} = \\color{#7c3aed}{c^2}`,
        insight: zh
          ? `即時驗算：$${m.a2} + ${m.b2} = ${m.c2}$，故斜邊 $c = ${m.cLatex}${m.cIsExactInt ? "" : ` \\approx ${m.c.toFixed(2)}`}$。整個證明只用了純平移！`
          : `Live check: $${m.a2} + ${m.b2} = ${m.c2}$, so $c = ${m.cLatex}${m.cIsExactInt ? "" : ` \\approx ${m.c.toFixed(2)}`}$. Pure rigid translation!`,
      },
    ];
  }

  if (topicId === "squares") {
    const m = computeSumOfSquaresMetrics(p.sqA, p.sqB);
    return [
      {
        title: zh ? "構造邊長為 (a + b) 的大正方形" : "Build a Square of Side (a + b)",
        description: zh
          ? `取 $a = ${m.a}$、$b = ${m.b}$，畫出邊長為 $a + b = ${m.sum}$ 的大正方形，整體面積為 $(${m.a}+${m.b})^2 = ${m.totalArea}$。`
          : `Choose $a = ${m.a}$ and $b = ${m.b}$ to form a square of side $a + b = ${m.sum}$ with total area $(${m.a}+${m.b})^2 = ${m.totalArea}$.`,
        formula: `(\\color{#2563eb}{${m.a}} + \\color{#d97706}{${m.b}})^2 = ${m.sum}^2 = ${m.totalArea}`,
        insight: zh
          ? "很多人會誤以為 $(a+b)^2 = a^2 + b^2$——把這塊正方形切開，就會一眼看出漏掉的那兩塊面積！"
          : "A classic mistake is writing $(a+b)^2 = a^2 + b^2$. Watch what happens when we slice this square along $a$ and $b$!",
      },
      {
        title: zh ? "沿著 a 與 b 切出四塊區域" : "Partition Both Sides into a and b",
        description: zh
          ? `把頂邊與左邊都切成 $\\color{#2563eb}{a=${m.a}}$ 與 $\\color{#d97706}{b=${m.b}}$ 兩段，內部自然分成四塊長方形與正方形。`
          : `Split both the top and left edges into $\\color{#2563eb}{a=${m.a}}$ and $\\color{#d97706}{b=${m.b}}$, dividing the interior into four clean pieces.`,
        formula: `(\\color{#2563eb}{a} + \\color{#d97706}{b})(\\color{#2563eb}{a} + \\color{#d97706}{b}) = \\color{#2563eb}{a^2} + \\color{#059669}{ab} + \\color{#059669}{ba} + \\color{#d97706}{b^2}`,
        insight: zh
          ? "兩條對角線上的角落才是正方形 $a^2$ 與 $b^2$；另外兩個角落是完全對稱的 $a\\times b$ 長方形。"
          : "Only two diagonal corners are squares ($a^2$ and $b^2$); the other two corners are twin $a\\times b$ rectangles.",
      },
      {
        title: zh ? "展開檢視：兩塊綠色 ab 長方形" : "Exploded View: Two Emerald ab Rectangles",
        description: zh
          ? `將四塊稍微拉開看清楚：藍色正方形面積 $${m.a2}$、橙色正方形面積 $${m.b2}$，還有兩塊綠色長方形各佔 $${m.ab}$！`
          : `Separating the pieces highlights all four areas: blue $a^2 = ${m.a2}$, amber $b^2 = ${m.b2}$, and two emerald $ab = ${m.ab}$ rectangles!`,
        formula: `\\color{#2563eb}{${m.a2}} + \\color{#059669}{${m.ab}} + \\color{#059669}{${m.ab}} + \\color{#d97706}{${m.b2}} = ${m.totalArea}`,
        insight: zh
          ? `這兩塊綠色長方形合起來就是 $2ab = ${m.twoAb}$，正是「交叉項」的幾何本體！`
          : `Those two emerald rectangles sum to $2ab = ${m.twoAb}$ — the visual meaning of the middle cross-term!`,
      },
      {
        title: zh ? "合併同類項：完全平方公式" : "Combine Terms: Square of a Sum",
        description: zh
          ? `把兩塊相同面積的 $ab$ 合併為 $2ab$，即得完全平方公式：$(${m.a}+${m.b})^2 = ${m.a2} + ${m.twoAb} + ${m.b2} = ${m.totalArea}$。`
          : `Combining the twin $ab$ rectangles into $2ab$ completes the identity: $(${m.a}+${m.b})^2 = ${m.a2} + ${m.twoAb} + ${m.b2} = ${m.totalArea}$.`,
        formula: `(\\color{#2563eb}{a} + \\color{#d97706}{b})^2 = \\color{#2563eb}{a^2} + \\color{#059669}{2ab} + \\color{#d97706}{b^2}`,
        insight: zh
          ? "拖動 $a$ 與 $b$ 滑桿，試試讓 $a = b$（四塊面積完全相等），或讓 $a = 8, b = 1$ 看角落 $b^2$ 如何縮小！"
          : "Slide $a$ and $b$ to try $a = b$ (all four pieces equal!) or $a = 8, b = 1$ to see the tiny corner $b^2$!",
      },
    ];
  }

  if (topicId === "odd") {
    const m = computeOddSumMetrics(p.oddN);
    const mid = Math.max(1, Math.min(m.n, Math.ceil(m.n / 2)));
    const midLast = 2 * mid - 1;
    const midSeries =
      mid <= 4
        ? Array.from({ length: mid }, (_, k) => 2 * k + 1).join("+")
        : `1+3+\\cdots+${midLast}`;
    return [
      {
        title: zh ? "從第 1 層的 1 格出發" : "Begin with the First 1×1 Tile",
        description: zh
          ? `先放上第 1 個奇數 $1$（1 個單位方格），它本身就是 $1\\times 1$ 的正方形；虛線框顯示我們目標的 $${m.n}\\times ${m.n}$ 正方形。`
          : `Start with the first odd number $1$ (a $1\\times 1$ square). The dashed outline previews our target $${m.n}\\times ${m.n}$ square.`,
        formula: `\\color{#2563eb}{1} = 1^2`,
        insight: zh
          ? "每增加一圈「L 形拐角（gnomon）」，正方形的寬和高就同時加 1。"
          : "Each L-shaped corner (gnomon) grows both the width and height of the square by 1.",
      },
      {
        title: zh ? `逐層包上 L 形奇數層（至第 ${mid} 層）` : `Wrap L-Shaped Layers (Up to Layer ${mid})`,
        description: zh
          ? `一層一層向外加：每往外擴張一圈，都需要「右邊一排 + 下方一排 + 轉角 1 格」，格子數必然是下一個奇數！`
          : `Each new L-layer adds one column on the right, one row on the bottom, plus 1 corner tile — always the next odd number!`,
        formula: `${midSeries} = ${mid}^2 = ${mid * mid}`,
        insight: zh
          ? `第 $k$ 層永遠剛好包含 $(k-1) + (k-1) + 1 = 2k - 1$ 個方格，因此奇數與平方天生是一對！`
          : `Layer $k$ always contains $(k-1) + (k-1) + 1 = 2k - 1$ unit squares — that's why odd numbers build squares!`,
      },
      {
        title: zh ? `第 ${m.n} 層 L 形拐角（+${m.lastOdd} 格）滑入` : `Layer ${m.n} Gnomon (+${m.lastOdd} Tiles) Slides In`,
        description: zh
          ? `原本的 $(${m.n}-1)\\times(${m.n}-1)$ 正方形共有 $${(m.n - 1) * (m.n - 1)}$ 格，再補上最外層的 $${m.lastOdd}$ 格 L 形拐角。`
          : `The inner $(${m.n}-1)\\times(${m.n}-1)$ square holds $${(m.n - 1) * (m.n - 1)}$ tiles; now the outermost L-gnomon of $${m.lastOdd}$ tiles slides into place.`,
        formula: `${(m.n - 1) * (m.n - 1)} + \\color{#e11d48}{(2\\cdot ${m.n} - 1)} = ${m.n - 1}^2 + \\color{#e11d48}{${m.lastOdd}} = ${m.n}^2`,
        insight: zh
          ? `這正是代數恆等式 $(n-1)^2 + (2n-1) = n^2$ 的立體圖解：多出來的 L 形恰好就是 $2n-1$！`
          : `This visually proves $(n-1)^2 + (2n-1) = n^2$: the extra L-border is literally $2n-1$!`,
      },
      {
        title: zh ? `拼成完整的 ${m.n} × ${m.n} 正方形` : `Complete ${m.n} × ${m.n} Square Assembled`,
        description: zh
          ? `前 $${m.n}$ 個奇數全部拼合完成，恰好填滿邊長 $${m.n}$ 的正方形，總方格數為 $${m.n}^2 = ${m.sum}$。`
          : `All $${m.n}$ odd layers lock together into an exact $${m.n}\\times ${m.n}$ square of total area $${m.n}^2 = ${m.sum}$.`,
        formula: `${m.seriesText} = \\color{#2563eb}{${m.n}^2} = \\color{#059669}{${m.sum}}`,
        insight: zh
          ? "拖動下方 $n$ 滑桿（1 到 10），即時觀察任意前 $n$ 個奇數如何一圈一圈長成 $n^2$！"
          : "Drag the $n$ slider from 1 to 10 to watch any number of odd layers assemble into $n^2$!",
      },
    ];
  }

  if (topicId === "nine") {
    const g = computeTriangleGeometry(p.vertices);
    const R = fmtFixed(g.circumradius / MATH_SCALE, 2);
    const r9 = fmtFixed(g.nineRadius / MATH_SCALE, 2);
    return [
      {
        title: zh ? "第一組點：三邊的中點 (M)" : "Group 1: Side Midpoints (M)",
        description: zh
          ? "找出三條邊的中點（藍色空心圓），構成決定一個唯一圓的最初三個點。"
          : "Locate the three side midpoints (blue rings) — these three points already determine a unique circle.",
        formula: "\\color{#2563eb}{BM_A = M_A C,\\quad CM_B = M_B A,\\quad AM_C = M_C B}",
        insight: zh
          ? "三邊中點形成「中點三角形」，它與原三角形相似，比例剛好是 $1\\colon 2$，所以其外接圓半徑必為 $R/2$！"
          : "The three midpoints form the medial triangle, similar to $\\triangle ABC$ at scale $1\\colon 2$, so its circumradius is $R/2$!",
      },
      {
        title: zh ? "第二組點：三條高的垂足 (D)" : "Group 2: Altitude Feet (D)",
        description: zh
          ? "從三頂點向對邊所在直線作高，三個綠色垂足神奇地也落在同一個圓上！"
          : "Drop altitudes from all three vertices — the three emerald feet remarkably land on that very same circle!",
        formula: "\\color{#059669}{AD_A\\perp BC,\\quad BD_B\\perp CA,\\quad CD_C\\perp AB}",
        insight: zh
          ? "即使拖成鈍角三角形讓垂足跑到邊的延長線上，它們依然精準貼在九點圓上！"
          : "Even in an obtuse triangle where feet fall on side extensions, all three stay strictly on the nine-point circle!",
      },
      {
        title: zh ? "第三組點：頂點到垂心 H 的中點 (X)" : "Group 3: Midpoints of AH, BH, CH (X)",
        description: zh
          ? "取各頂點與垂心 $H$ 連線的中點（橙色實心點），稱作歐拉點，也全都在圓上。"
          : "Take the midpoints of segments $AH, BH, CH$ (amber Euler points) — they join the same circle too!",
        formula: "\\color{#d97706}{AX_A = X_A H,\\quad BX_B = X_B H,\\quad CX_C = X_C H}",
        insight: zh
          ? "以垂心 $H$ 為位似中心做 $1/2$ 縮放，整個外接圓會縮小成半徑 $R/2$ 的圓，正好把三個頂點映到 $X_A, X_B, X_C$！"
          : "Scaling the circumcircle by $1/2$ centered at $H$ maps $A, B, C$ directly onto $X_A, X_B, X_C$!",
      },
      {
        title: zh ? "九點共圓：圓心 N 與半徑 r₉ = R/2" : "All Nine Points Share One Circle",
        description: zh
          ? `全部九個構造點同在紫色九點圓上，圓心 $N$ 正是 $O$ 與 $H$ 的中點，半徑 $r_9 = ${r9} = \\frac{1}{2} R$（$R = ${R}$）。`
          : `All nine points lie on the violet circle centered at $N = \\frac{O+H}{2}$ with exact radius $r_9 = ${r9} = \\frac{1}{2} R$ ($R = ${R}$).`,
        formula: `\\color{#7c3aed}{N = \\frac{\\color{#d97706}{O} + \\color{#e11d48}{H}}{2}},\\qquad \\color{#7c3aed}{r_9 = \\frac{R}{2} = ${r9}}`,
        insight: zh
          ? "因為 $N$ 是 $OH$ 的中點，九點圓圓心 $N$ 也坐落在歐拉線上！"
          : "Because $N$ is the midpoint of $OH$, the nine-point center $N$ sits right on the Euler line too!",
      },
    ];
  }

  if (topicId === "simson") {
    const sim = computeSimsonGeometry(p.vertices, p.simsonAngle);
    const deg = Math.round(sim?.angleDegrees ?? p.simsonAngle);
    const areaStr = fmtFixed(sim?.collinearityAreaMath ?? 0, 4);
    return [
      {
        title: zh ? "在外接圓上選取動點 P" : "Place Moving Point P on the Circumcircle",
        description: zh
          ? `畫出 $\\triangle ABC$ 的外接圓，讓藍色動點 $P$ 沿圓周自由滑動（目前角度 $${deg}^\\circ$）。`
          : `Draw the circumcircle of $\\triangle ABC$ and place blue point $P$ freely on the circle (currently $${deg}^\\circ$).`,
        formula: `\\color{#2563eb}{OP} = \\color{#d97706}{R}\\quad (\\theta_P = ${deg}^\\circ)`,
        insight: zh
          ? "西姆松線的充要條件正是「$P$ 在外接圓上」——一旦離開圓周，三個垂足就會立刻張成三角形！"
          : "Being on the circumcircle is both necessary and sufficient: step $P$ off the circle and $D, E, F$ immediately form a triangle!",
      },
      {
        title: zh ? "作出第一個垂足 D" : "Drop the First Perpendicular Foot D",
        description: zh
          ? "從 $P$ 向邊 $BC$ 所在直線作垂線，記垂足為綠色點 $D$（若落在邊外會自動顯示虛線延長線）。"
          : "Project $P$ orthogonally onto line $BC$ to get emerald foot $D$ (dashed extension shown when outside segment $BC$).",
        formula: "\\color{#059669}{\\overrightarrow{DP}\\cdot\\overrightarrow{BC} = 0}",
        insight: zh
          ? "點積為零表示 $\\overrightarrow{DP}\\perp\\overrightarrow{BC}$；當 $P$ 剛好經過 $B$ 或 $C$ 時，$D$ 就會與該頂點重合。"
          : "Zero dot product guarantees $\\overrightarrow{DP}\\perp\\overrightarrow{BC}$; when $P$ passes $B$ or $C$, $D$ coincides with that vertex.",
      },
      {
        title: zh ? "作出其餘兩個垂足 E、F" : "Project onto the Other Two Sides (E, F)",
        description: zh
          ? "同樣將 $P$ 垂直投影到直線 $CA$ 與 $AB$，得到另外兩個綠色垂足 $E$ 與 $F$。"
          : "Orthogonally project $P$ onto lines $CA$ and $AB$ to obtain feet $E$ and $F$.",
        formula: "\\color{#059669}{D = \\operatorname{proj}_{BC}(P),\\quad E = \\operatorname{proj}_{CA}(P),\\quad F = \\operatorname{proj}_{AB}(P)}",
        insight: zh
          ? "先用肉眼看看這三個綠色點 $D, E, F$——無論 $P$ 轉到哪裡，它們是不是像磁鐵一樣排成一條線？"
          : "Eyeball those three emerald dots $D, E, F$ as you drag $P$ — notice how they snap into perfect alignment!",
      },
      {
        title: zh ? "西姆松線：D、E、F 恆共線" : "Simson Line: D, E, F Are Always Collinear",
        description: zh
          ? `連接 $D, E, F$ 得到洋紅色的西姆松線。即時測量 $\\triangle DEF$ 的面積為 $${areaStr}$，精準驗證三點共線！`
          : `The crimson Simson line passes through $D, E, F$. Live measured area $\\Delta(D,E,F) = ${areaStr}$ confirms exact collinearity!`,
        formula: zh
          ? `\\color{#e11d48}{D,\\ E,\\ F\\ \\text{共線}},\\qquad \\operatorname{Area}(\\triangle DEF) = ${areaStr}`
          : `\\color{#e11d48}{D,\\ E,\\ F\\ \\text{collinear}},\\qquad \\operatorname{Area}(\\triangle DEF) = ${areaStr}`,
        insight: zh
          ? "拖動 $P$ 繞圓一周，觀察西姆松線旋轉的包絡線——它其實描繪出一條優美的三尖擺線（Steiner deltoid）！"
          : "Drag $P$ around the circle and watch the Simson line sweep gracefully — its envelope forms the famous Steiner deltoid!",
      },
    ];
  }

  if (topicId === "midline") {
    const g = computeTriangleGeometry(p.vertices);
    const lenDE = fmtFixed(g.lenDE / MATH_SCALE, 2);
    const lenBC = fmtFixed(g.lenBC / MATH_SCALE, 2);
    return [
      {
        title: zh ? "從任意三角形 ABC 出發" : "Start with Any Triangle ABC",
        description: zh
          ? "任意拖曳三個頂點 $A, B, C$ 或在右側輸入整數座標，這個性質對所有銳角、直角與鈍角三角形都成立。"
          : "Drag vertices $A, B, C$ freely or enter exact coordinates in the HUD — this theorem holds for every non-degenerate triangle.",
        formula: "\\triangle ABC",
        insight: zh
          ? "無論三角形被拉得多細長或多傾斜，中位線永遠鎖定底邊方向與一半長度。"
          : "No matter how stretched or tilted the triangle becomes, the midsegment locks onto half the base length and direction.",
      },
      {
        title: zh ? "取兩邊中點 D、E" : "Mark Midpoints D and E",
        description: zh
          ? "分別取 $AB$ 中點 $D$（藍色）與 $AC$ 中點 $E$（橙色），相同刻痕表示被平分的等長線段。"
          : "Mark midpoint $D$ of $AB$ (blue) and midpoint $E$ of $AC$ (amber). Matching tick marks indicate equal halves.",
        formula: "\\color{#2563eb}{AD = DB},\\qquad \\color{#d97706}{AE = EC}",
        insight: zh
          ? "中點意味著從頂點 $A$ 出發沿兩邊走一半路程，形成 $1\\colon 2$ 的縮放比例。"
          : "Midpoints mean stepping halfway along both sides from $A$, creating an exact $1\\colon 2$ scaling.",
      },
      {
        title: zh ? "連接中位線 DE：必與 BC 平行" : "Connect Midsegment DE: Parallel to BC",
        description: zh
          ? "連接 $D$ 與 $E$ 得到綠色中位線，雙箭號標示 $DE$ 與第三邊 $BC$ 方向完全一致。"
          : "Joining $D$ and $E$ forms the emerald midsegment — matching arrows indicate $DE$ runs strictly parallel to $BC$.",
        formula: "\\color{#059669}{DE \\parallel BC},\\qquad \\overrightarrow{DE} = \\tfrac{1}{2}\\overrightarrow{BC}",
        insight: zh
          ? "從向量觀點一眼看穿：$\\overrightarrow{DE} = \\frac{1}{2}(\\vec{c}-\\vec{b}) = \\frac{1}{2}\\overrightarrow{BC}$，方向相同且長度減半！"
          : "Vectors reveal both facts at once: $\\overrightarrow{DE} = \\frac{1}{2}(\\vec{c}-\\vec{b}) = \\frac{1}{2}\\overrightarrow{BC}$!",
      },
      {
        title: zh ? "相似縮放：DE = ½ BC 且面積比 1 : 4" : "Similarity: DE = ½ BC and Area Ratio 1 : 4",
        description: zh
          ? `由 SAS 相似得 $\\triangle ADE \\sim \\triangle ABC$（相似比 $1\\colon 2$），即時長度 $DE = ${lenDE}$ 正好是 $BC = ${lenBC}$ 的一半！`
          : `By SAS similarity, $\\triangle ADE \\sim \\triangle ABC$ (ratio $1\\colon 2$). Live length $DE = ${lenDE}$ is exactly half of $BC = ${lenBC}$!`,
        formula: `\\color{#d97706}{\\triangle ADE} \\sim \\color{#2563eb}{\\triangle ABC},\\quad \\color{#059669}{DE = ${lenDE} = \\tfrac{1}{2} BC}`,
        insight: zh
          ? "邊長縮小為 $\\frac{1}{2}$，面積就會縮小為 $(\\frac{1}{2})^2 = \\frac{1}{4}$——上方小三角形正好佔整體面積的四分之一！"
          : "Halving every linear dimension quarters the area: $\\text{Area}(\\triangle ADE) = \\frac{1}{4}\\text{Area}(\\triangle ABC)$!",
      },
    ];
  }

  // Topic 08: Inscribed Angle Theorem (Full 360° A, B, C + Major/Minor Arc + Cyclic Quad)
  const g = computeInscribedAngleGeometry(p.inscribedAngles);
  const thetaStr = fmt(g.centralAngle, 1);
  const phiStr = fmt(g.inscribedAngle, 1);
  const majorPhiStr = fmt(g.majorArcInscribedAngle, 1);

  return [
    {
      title: zh ? "在圓周上自由配置 A、B、C 三點" : "Place A, B, and C Anywhere on the Circle",
      description: zh
        ? "以 $O$ 為圓心畫圓，**$A$、$B$、$C$ 三個頂點皆可繞整圓 $360^\\circ$ 自由拖曳**！試試把 $C$ 拖過 $A$ 或 $B$ 進入劣弧！"
        : "Drag **all three vertices $A$, $B$, and $C$ smoothly around the entire $360^\\circ$ circle** — try pulling $C$ right onto the minor arc!",
      formula: "\\color{#d97706}{OA = OB = OC = R}",
      insight: zh
        ? "弦 $AB$ 將圓周分成優弧與劣弧兩段（直徑時則是兩個半圓）。頂點 $C$ 落在哪一段弧，決定了它所對的是哪一段弧！"
        : "Chord $AB$ divides the circle into a major arc and a minor arc (or two semicircles if $AB$ is a diameter).",
    },
    {
      title: zh
        ? g.cOnMinorArc
          ? "劣弧上的圓周角 φ（鈍角！）"
          : g.isSemicircle
            ? "半圓上的圓周角 φ = 90°（泰勒斯定理）"
            : "優弧上的圓周角 φ = ∠ACB"
        : g.cOnMinorArc
          ? "Inscribed Angle φ on Minor Arc (Obtuse!)"
          : g.isSemicircle
            ? "Angle in a Semicircle φ = 90° (Thales)"
            : "Inscribed Angle φ = ∠ACB",
      description: zh
        ? `連接 $CA$ 與 $CB$ 形成綠色圓周角 $\\phi = \\angle ACB = ${phiStr}^\\circ$。它所截的是不含 $C$ 的那一段弧 $AB$。`
        : `Chords $CA$ and $CB$ form the emerald inscribed angle $\\phi = \\angle ACB = ${phiStr}^\\circ$, subtending the arc $AB$ opposite $C$.`,
      formula: `\\color{#059669}{\\phi = \\angle ACB = ${phiStr}^\\circ}`,
      insight: zh
        ? g.cOnMinorArc
          ? `目前 $C$ 在劣弧上，所以 $\\phi = ${phiStr}^\\circ > 90^\\circ$！只要 $C$ 留在同一段弧上滑動，$\\phi$ 的度數始終保持不變！`
          : `試著固定 $A, B$ 並沿同一段弧拖動 $C$：雖然三角形形狀劇烈變化，圓周角 $\\phi = ${phiStr}^\\circ$ 卻紋絲不動！`
        : g.cOnMinorArc
          ? `$C$ is now on the minor arc, making $\\phi = ${phiStr}^\\circ > 90^\\circ$! Sliding $C$ anywhere along this arc keeps $\\phi$ completely constant.`
          : `Keep $A, B$ fixed and slide $C$ along the arc: the triangle morphs dramatically yet $\\phi = ${phiStr}^\\circ$ stays rock steady!`,
    },
    {
      title: zh
        ? g.cOnMinorArc
          ? "所對大弧的優圓心角 θ (> 180°) 與圓內接四邊形"
          : "同弧所對的圓心角 θ = ∠AOB"
        : g.cOnMinorArc
          ? "Reflex Central Angle θ (> 180°) & Cyclic Quad"
          : "Central Angle θ = ∠AOB on the Same Arc",
      description: zh
        ? g.cOnMinorArc
          ? `當 $C$ 跨進劣弧時，所截的是紅色**大弧**，對應**優圓心角** $\\theta = ${thetaStr}^\\circ$！同時虛線四邊形 $ACBC'$ 顯示對角互補。`
          : `連接半徑 $OA, OB$ 得到紅色圓心角 $\\theta = \\angle AOB = ${thetaStr}^\\circ$，與 $\\phi$ 截的是完全相同的紅色弧 $AB$。`
        : g.cOnMinorArc
          ? `With $C$ on the minor arc, the intercepted arc is the bold crimson **major arc**, giving reflex $\\theta = ${thetaStr}^\\circ$! Dashed quad $ACBC'$ shows supplementary opposite angles.`
          : `Radii $OA, OB$ form the crimson central angle $\\theta = \\angle AOB = ${thetaStr}^\\circ$ subtending the exact same crimson arc $AB$.`,
      formula: g.cOnMinorArc
        ? `\\color{#e11d48}{\\theta_{\\text{reflex}} = ${thetaStr}^\\circ},\\quad \\color{#059669}{\\phi_{\\text{minor}} = ${phiStr}^\\circ = 180^\\circ - ${majorPhiStr}^\\circ}`
        : `\\color{#e11d48}{\\theta = \\angle AOB = ${thetaStr}^\\circ},\\quad \\color{#059669}{\\phi = ${phiStr}^\\circ}`,
      insight: zh
        ? g.cOnMinorArc
          ? `圓內接四邊形 $ACBC'$ 對角相加 $= \\phi + \\phi' = ${phiStr}^\\circ + ${majorPhiStr}^\\circ = 180^\\circ$，因為兩者的圓心角加起來剛好是整圓 $360^\\circ$！`
          : "把 $C$ 一路拖過 $A$ 或 $B$ 進入下方劣弧，馬上親眼看見優圓心角與對角互補！"
        : g.cOnMinorArc
          ? `Opposite angles of cyclic quad $ACBC'$ satisfy $\\phi + \\phi' = ${phiStr}^\\circ + ${majorPhiStr}^\\circ = 180^\\circ$ because their central angles sum to $360^\\circ$!`
          : "Drag $C$ right past $A$ or $B$ into the minor arc to watch the reflex central angle and cyclic quadrilateral rule kick in live!",
    },
    {
      title: zh ? "核心結論：θ = 2φ（全圓皆成立！）" : "Core Theorem: θ = 2φ (Everywhere on Circle!)",
      description: zh
        ? `畫出直徑 $CT$，利用等腰三角形 $OAC$、$OBC$ 的外角性質，即可精確證明同弧圓心角恆為圓周角的兩倍：$${thetaStr}^\\circ = 2 \\times ${phiStr}^\\circ$！`
        : `Drawing diameter $CT$ splits the figure into isosceles triangles $OAC$ and $OBC$, proving $\\theta = 2\\phi$ everywhere: $${thetaStr}^\\circ = 2 \\times ${phiStr}^\\circ$!`,
      formula: g.cOnMinorArc
        ? `\\color{#e11d48}{\\theta=${thetaStr}^\\circ}=2\\color{#059669}{\\phi},\\;\\; \\color{#059669}{${phiStr}^\\circ}+\\color{#6366f1}{${majorPhiStr}^\\circ}=180^\\circ`
        : `\\color{#e11d48}{\\theta = ${thetaStr}^\\circ} = 2\\cdot\\color{#059669}{\\phi\\ (${phiStr}^\\circ)}`,
      insight: zh
        ? g.isSemicircle
          ? "半圓特例（泰勒斯定理）：當弦 $AB$ 是直徑時，$\\theta = 180^\\circ$，圓周角必為直角 $\\phi = 90^\\circ$！"
          : "不論 $C$ 在優弧、劣弧，還是拖動 $A, B$ 變成直徑（半圓 $180^\\circ/90^\\circ$），$\\theta = 2\\phi$ 永遠精準成立！"
        : g.isSemicircle
          ? "Thales' Theorem special case: when $AB$ is a diameter, $\\theta = 180^\\circ$, forcing a right angle $\\phi = 90^\\circ$!"
          : "Whether $C$ is on the major arc, minor arc, or $AB$ forms a diameter, $\\theta = 2\\phi$ holds universally!",
    },
  ];
}

export function getProofBlock(topicId: TopicId, lang: Lang): ProofBlock | null {
  const zh = lang === "zh";
  switch (topicId) {
    case "triangle":
      return {
        summary: zh ? "為什麼 GH : OG = 2 : 1？展開向量證明" : "Why GH : OG = 2 : 1? Expand Vector Proof",
        items: [
          {
            type: "text",
            value: zh
              ? "以外心 $O$ 為原點，設三頂點位置向量為 $\\vec{u},\\vec{v},\\vec{w}$，因在外接圓上故 $|\\vec{u}|=|\\vec{v}|=|\\vec{w}|=R$。定義 $\\vec{h}=\\vec{u}+\\vec{v}+\\vec{w}$："
              : "Set Circumcenter $O$ as origin with vertex vectors $\\vec{u},\\vec{v},\\vec{w}$ of length $R$. Let $\\vec{h}=\\vec{u}+\\vec{v}+\\vec{w}$:",
          },
          { type: "math", value: "(\\vec{h}-\\vec{u})\\cdot(\\vec{v}-\\vec{w})=|\\vec{v}|^2-|\\vec{w}|^2=0" },
          {
            type: "text",
            value: zh
              ? "可見 $\\vec{h}$ 對應點到 $A$ 的連線垂直於 $BC$，同理對各邊皆垂直，故 $\\overrightarrow{OH}=\\vec{u}+\\vec{v}+\\vec{w}$。又重心滿足 $\\overrightarrow{OG}=\\frac{1}{3}(\\vec{u}+\\vec{v}+\\vec{w})$："
              : "Thus the vector from $A$ to $\\vec{h}$ is perpendicular to $BC$ (and similarly for $B,C$), so $\\overrightarrow{OH}=\\vec{u}+\\vec{v}+\\vec{w}=3\\overrightarrow{OG}$:",
          },
          { type: "math", value: "\\overrightarrow{GH} = \\overrightarrow{OH} - \\overrightarrow{OG} = 2\\overrightarrow{OG}" },
        ],
      };
    case "pythagoras":
      return {
        summary: zh ? "展開代數面積等式證明" : "Expand Algebraic Area Proof",
        items: [
          {
            type: "text",
            value: zh
              ? "外框是邊長 $a+b$ 的正方形，面積為 $(a+b)^2$。用兩種無重疊拼法計算同一外框面積："
              : "The outer square has side $a+b$ and area $(a+b)^2$. Computing its area in two non-overlapping ways:",
          },
          { type: "math", value: "(a+b)^2 = 4\\left(\\frac{ab}{2}\\right) + c^2 = 2ab + c^2" },
          { type: "math", value: "(a+b)^2 = 2ab + a^2 + b^2 \\implies a^2 + b^2 = c^2" },
        ],
      };
    case "squares":
      return {
        summary: zh ? "展開分配律代數驗證" : "Expand Distributive Law Proof",
        items: [
          {
            type: "text",
            value: zh
              ? "長方形面積即為長乘寬，將 $(a+b)(a+b)$ 套用乘法分配律，正好對應圖中四塊區域："
              : "Applying the distributive law to $(a+b)(a+b)$ maps term-for-term onto the four blocks:",
          },
          { type: "math", value: "(a+b)^2 = a(a+b) + b(a+b) = a^2 + ab + ba + b^2 = a^2 + 2ab + b^2" },
        ],
      };
    case "odd":
      return {
        summary: zh ? "展開數學歸納與裂項求和證明" : "Expand Telescoping Sum Proof",
        items: [
          {
            type: "text",
            value: zh
              ? "每個 L 形拐角恰好是相鄰兩平方數之差：$2k-1 = k^2 - (k-1)^2$，逐項相加中間全數消去："
              : "Each L-gnomon equals the difference of consecutive squares, $2k-1 = k^2 - (k-1)^2$, telescoping cleanly:",
          },
          { type: "math", value: "\\sum_{k=1}^{n}(2k-1) = \\sum_{k=1}^{n}\\bigl(k^2-(k-1)^2\\bigr) = n^2 - 0^2 = n^2" },
        ],
      };
    case "nine":
      return {
        summary: zh ? "為什麼九點共圓？展開向量證明" : "Why Nine Points Share a Circle? Expand Proof",
        items: [
          {
            type: "text",
            value: zh
              ? "以外心 $O$ 為原點，$\\vec{h}=\\vec{a}+\\vec{b}+\\vec{c}$，令九點圓圓心 $\\vec{n}=\\vec{h}/2$。對 $BC$ 中點 $M_A$ 與 $AH$ 中點 $X_A$："
              : "With $O$ as origin, $\\vec{h}=\\vec{a}+\\vec{b}+\\vec{c}$ and $\\vec{n}=\\vec{h}/2$. For $M_A = \\frac{\\vec{b}+\\vec{c}}{2}$ and $X_A = \\frac{\\vec{a}+\\vec{h}}{2}$:",
          },
          { type: "math", value: "X_A - \\vec{n} = \\frac{\\vec{a}}{2},\\qquad M_A - \\vec{n} = -\\frac{\\vec{a}}{2}" },
          {
            type: "text",
            value: zh
              ? "故 $X_A M_A$ 是以 $N$ 為圓心、$R/2$ 為半徑的圓之直徑；又 $X_A D_A \\perp D_A M_A$，由泰勒斯定理知垂足 $D_A$ 必在此圓上！"
              : "Hence $X_A M_A$ is a diameter of the circle $(N, R/2)$. Since $\\angle X_A D_A M_A = 90^\\circ$, foot $D_A$ lies on this circle too!",
          },
        ],
      };
    case "simson":
      return {
        summary: zh ? "為什麼三個垂足共線？展開有向角證明" : "Why Are D, E, F Collinear? Directed Angle Proof",
        items: [
          {
            type: "text",
            value: zh
              ? "因 $\\angle PDC = \\angle PEC = 90^\\circ$，$P,D,C,E$ 四點共圓；同理 $P,E,A,F$ 四點共圓。配合 $A,B,C,P$ 共圓，用模 $180^\\circ$ 有向角："
              : "Since $\\angle PDC = \\angle PEC = 90^\\circ$, $P,D,C,E$ are concyclic; likewise $P,E,A,F$ and $A,B,C,P$. Using directed angles mod $180^\\circ$:",
          },
          { type: "math", value: "\\angle DEP \\equiv \\angle DCP \\equiv \\angle BCP \\equiv \\angle BAP \\equiv \\angle FAP \\equiv \\angle FEP \\pmod{180^\\circ}" },
          {
            type: "text",
            value: zh
              ? "因此直線 $ED$ 與 $EF$ 重合，即 $D, E, F$ 必然共線！"
              : "Therefore lines $ED$ and $EF$ coincide, proving $D, E, F$ are always collinear!",
          },
        ],
      };
    case "midline":
      return {
        summary: zh ? "為什麼平行又恰好是一半？展開向量證明" : "Why Parallel & Half-Length? Vector Proof",
        items: [
          {
            type: "text",
            value: zh
              ? "設 $A, B, C$ 位置向量為 $\\vec{a},\\vec{b},\\vec{c}$，中點 $D=\\frac{\\vec{a}+\\vec{b}}{2}$、$E=\\frac{\\vec{a}+\\vec{c}}{2}$，相減即得："
              : "With position vectors $\\vec{a},\\vec{b},\\vec{c}$, midpoints $D=\\frac{\\vec{a}+\\vec{b}}{2}$ and $E=\\frac{\\vec{a}+\\vec{c}}{2}$ satisfy:",
          },
          { type: "math", value: "\\overrightarrow{DE} = \\vec{e} - \\vec{d} = \\frac{1}{2}(\\vec{c} - \\vec{b}) = \\frac{1}{2}\\overrightarrow{BC}" },
        ],
      };
    case "inscribed":
      return {
        summary: zh ? "為什麼 θ = 2φ 且圓內接四邊形對角互補？" : "Why θ = 2φ & Cyclic Opposite Angles = 180°?",
        items: [
          {
            type: "text",
            value: zh
              ? "作直徑 $CT$，因 $OA = OC = OB = R$，$\\triangle OAC$ 與 $\\triangle OBC$ 均為等腰三角形，由三角形外角等於兩內對角和："
              : "Draw diameter $CT$. Since $OA = OC = OB = R$, both $\\triangle OAC$ and $\\triangle OBC$ are isosceles, giving exterior angles:",
          },
          { type: "math", value: "\\angle AOT = 2\\angle ACT,\\qquad \\angle TOB = 2\\angle TCB \\implies \\theta = 2\\phi" },
          {
            type: "text",
            value: zh
              ? "當 $C$ 進入劣弧時，優圓心角 $\\theta_{\\text{reflex}} = 360^\\circ - \\theta_{\\text{minor}}$，故 $\\phi_{\\text{minor}} = \\frac{\\theta_{\\text{reflex}}}{2} = 180^\\circ - \\phi_{\\text{major}}$！"
              : "When $C$ enters the minor arc, $\\theta_{\\text{reflex}} = 360^\\circ - \\theta_{\\text{minor}}$, so $\\phi_{\\text{minor}} = \\frac{1}{2}\\theta_{\\text{reflex}} = 180^\\circ - \\phi_{\\text{major}}$!",
          },
        ],
      };
  }
}
