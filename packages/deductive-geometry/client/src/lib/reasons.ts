export type ReasonItem = {
  code: string;
  zh: string;
  en: string;
  extra?: boolean;
};

export type ReasonGroup = {
  id: string;
  title: string;
  zh: string;
  items: ReasonItem[];
};

export const REASON_GROUPS: ReasonGroup[] = [
  {
    id: "angles",
    title: "Angles & Lines",
    zh: "角與直線",
    items: [
      { code: "∠s at a pt.", zh: "同頂角之和為 360°", en: "angles at a point" },
      { code: "adj. ∠s on st. line", zh: "直線上的鄰角互補（180°）", en: "adjacent angles on a straight line" },
      { code: "vert. opp. ∠s", zh: "對頂角相等", en: "vertically opposite angles" },
      { code: "adj. ∠s", zh: "鄰角（共用頂點與一邊）", en: "adjacent angles" },
      { code: "comp. ∠s", zh: "互餘角（和為 90°）", en: "complementary angles" },
      { code: "supp. ∠s", zh: "互補角（和為 180°）", en: "supplementary angles" },
    ],
  },
  {
    id: "parallel",
    title: "Parallel Lines",
    zh: "平行線",
    items: [
      { code: "corr. ∠s, AB ∥ CD", zh: "同位角相等（已知 AB ∥ CD）", en: "corresponding angles" },
      { code: "alt. ∠s, AB ∥ CD", zh: "內錯角相等（已知 AB ∥ CD）", en: "alternate angles" },
      { code: "int. ∠s, AB ∥ CD", zh: "同旁內角互補（已知 AB ∥ CD）", en: "interior angles on the same side" },
      { code: "corr. ∠s equal ⇒ ∥", zh: "同位角相等，故兩線平行", en: "converse: corresponding angles" },
      { code: "alt. ∠s equal ⇒ ∥", zh: "內錯角相等，故兩線平行", en: "converse: alternate angles" },
      { code: "int. ∠s supp. ⇒ ∥", zh: "同旁內角互補，故兩線平行", en: "converse: interior angles" },
      { code: "distance between ∥ lines", zh: "平行線間的距離處處相等", en: "distance between parallel lines" },
    ],
  },
  {
    id: "triangle",
    title: "Triangles",
    zh: "三角形",
    items: [
      { code: "∠ sum of Δ", zh: "三角形內角和為 180°", en: "angle sum of a triangle" },
      { code: "ext. ∠ of Δ", zh: "三角形外角等於兩個內對角之和", en: "exterior angle of a triangle" },
      { code: "base ∠s, isos. Δ", zh: "等腰三角形的底角相等", en: "base angles of an isosceles triangle" },
      { code: "sides opp. equal ∠s", zh: "等角對等邊", en: "sides opposite equal angles" },
      { code: "prop. of isos. Δ", zh: "等腰三角形頂角平分線垂直平分底邊", en: "properties of an isosceles triangle" },
      { code: "mid-point theorem", zh: "中點定理：中位線平行於第三邊且為其一半", en: "mid-point theorem" },
      { code: "converse of mid-point theorem", zh: "中點定理的逆定理", en: "converse of mid-point theorem" },
    ],
  },
  {
    id: "congruent",
    title: "Congruence",
    zh: "全等三角形",
    items: [
      { code: "SSS", zh: "三邊分別相等", en: "side-side-side" },
      { code: "SAS", zh: "兩邊及其夾角分別相等", en: "side-angle-side" },
      { code: "ASA", zh: "兩角及其夾邊分別相等", en: "angle-side-angle" },
      { code: "AAS", zh: "兩角及其中一角的對邊分別相等", en: "angle-angle-side" },
      { code: "RHS", zh: "斜邊及一股分別相等（先有直角）", en: "right angle-hypotenuse-side" },
      { code: "corr. sides, ≅Δs", zh: "全等三角形的對應邊相等", en: "corresponding sides of congruent triangles" },
      { code: "corr. ∠s, ≅Δs", zh: "全等三角形的對應角相等", en: "corresponding angles of congruent triangles" },
    ],
  },
  {
    id: "similar",
    title: "Similarity",
    zh: "相似三角形",
    items: [
      { code: "AAA", zh: "三個角分別相等（或兩個角）", en: "equiangular" },
      { code: "3 sides proportional", zh: "三邊成比例", en: "three sides proportional" },
      { code: "2 sides prop. & inc. ∠", zh: "兩邊成比例且夾角相等", en: "two sides proportional and included angle equal" },
      { code: "corr. sides, ~Δs", zh: "相似三角形的對應邊成比例", en: "corresponding sides of similar triangles" },
      { code: "corr. ∠s, ~Δs", zh: "相似三角形的對應角相等", en: "corresponding angles of similar triangles" },
      { code: "area ratio = k²", zh: "相似三角形的面積比為相似比的平方", en: "ratio of areas" },
      { code: "volume ratio = k³", zh: "相似立體的體積比為相似比的立方", en: "ratio of volumes" },
    ],
  },
  {
    id: "quadrilateral",
    title: "Quadrilaterals",
    zh: "四邊形",
    items: [
      { code: "opp. sides of ∥gram", zh: "平行四邊形的對邊相等", en: "opposite sides of a parallelogram" },
      { code: "opp. ∠s of ∥gram", zh: "平行四邊形的對角相等", en: "opposite angles of a parallelogram" },
      { code: "diag. of ∥gram bisect each other", zh: "平行四邊形的對角線互相平分", en: "diagonals of a parallelogram" },
      { code: "opp. sides equal ⇒ ∥gram", zh: "兩組對邊分別相等，故為平行四邊形", en: "test: opposite sides equal" },
      { code: "opp. ∠s equal ⇒ ∥gram", zh: "兩組對角分別相等，故為平行四邊形", en: "test: opposite angles equal" },
      { code: "diag. bisect each other ⇒ ∥gram", zh: "對角線互相平分，故為平行四邊形", en: "test: diagonals bisect" },
      { code: "one pair opp. sides equal & ∥", zh: "一組對邊相等且平行，故為平行四邊形", en: "test: one pair equal and parallel" },
      { code: "diag. of rectangle equal", zh: "矩形的對角線相等", en: "diagonals of a rectangle" },
      { code: "diag. of rhombus ⊥", zh: "菱形的對角線互相垂直", en: "diagonals of a rhombus" },
      { code: "diag. of rhombus bisect ∠s", zh: "菱形的對角線平分一組對角", en: "diagonals bisect angles of a rhombus" },
      { code: "diag. of kite", zh: "箏形的對角線互相垂直，一條平分另一條", en: "diagonals of a kite" },
      { code: "prop. of trapezium", zh: "梯形有一組對邊平行", en: "properties of a trapezium" },
    ],
  },
  {
    id: "polygon",
    title: "Polygons",
    zh: "多邊形",
    items: [
      { code: "∠ sum of polygon", zh: "凸 n 邊形內角和為 (n − 2) × 180°", en: "angle sum of a polygon" },
      { code: "ext. ∠ sum of polygon", zh: "凸多邊形外角和為 360°", en: "sum of exterior angles" },
      { code: "regular polygon", zh: "正多邊形每個內角／外角相等", en: "regular polygon" },
    ],
  },
  {
    id: "centres",
    title: "Centres",
    zh: "三角形四心",
    items: [
      { code: "centroid", zh: "三條中線交於重心", en: "centroid" },
      { code: "prop. of centroid", zh: "重心把每條中線分成 2 : 1", en: "centroid divides medians 2 : 1" },
      { code: "circumcentre", zh: "三條垂直平分線交於外心", en: "circumcentre" },
      { code: "incentre", zh: "三條角平分線交於內心", en: "incentre" },
      { code: "orthocentre", zh: "三條高交於垂心", en: "orthocentre" },
      { code: "⊥ bisector: equidistant", zh: "垂直平分線上的點到兩端等距", en: "perpendicular bisector" },
      { code: "∠ bisector: equidistant", zh: "角平分線上的點到兩邊等距", en: "angle bisector" },
      { code: "Euler line", zh: "O、G、H 共線，OG : GH = 1 : 2", en: "Euler line", extra: true },
    ],
  },
  {
    id: "general",
    title: "General",
    zh: "一般",
    items: [
      { code: "given", zh: "已知條件", en: "given" },
      { code: "construction", zh: "作圖（輔助線）", en: "construction" },
      { code: "common side", zh: "公共邊", en: "common side" },
      { code: "common angle", zh: "公共角", en: "common angle" },
    ],
  },
];

export const REASON_COUNT = REASON_GROUPS.reduce((n, g) => n + g.items.length, 0);
