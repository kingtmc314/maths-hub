import { computeCenters, dist2D, polygonArea, type NamedPoint, type SolidType } from "./geometry";

export type DerivationTopic = "cosine" | "sine" | "area" | "heron" | "incenter" | "euler" | "volume";
export interface DerivationStep { title: [string, string]; explanation: [string, string]; latex: string; }
export const TOPICS: Record<DerivationTopic, [string, string]> = {
  cosine: ["餘弦定理", "Cosine rule"], sine: ["正弦定理", "Sine rule"],
  area: ["三角形面積", "Triangle area"], heron: ["海龍公式", "Heron's formula"],
  incenter: ["內心與內切圓", "Incenter & incircle"], euler: ["Euler 線與九點圓", "Euler line & nine-point circle"],
  volume: ["柱體／錐體體積", "Prism / pyramid volume"],
};
const f = (n: number) => Number(n.toFixed(4)).toString();

// Rigidly orient the current triangle with AB horizontal. Reflection only
// changes orientation, never the side lengths, angles or centre ratios.
export function triangleFrame(points: NamedPoint[]) {
  if (points.length !== 3) return null;
  const [p, q, r] = points;
  const c = dist2D(p, q), b = dist2D(p, r), a = dist2D(q, r);
  if (c < 1e-9 || b < 1e-9 || a < 1e-9) return null;
  const x = ((r.x - p.x) * (q.x - p.x) + (r.y - p.y) * (q.y - p.y)) / c;
  const h = Math.abs(((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)) / c);
  if (h < 1e-9 * Math.max(a, b, c)) return null;
  const A = Math.acos(Math.max(-1, Math.min(1, x / b))) * 180 / Math.PI;
  const B = Math.acos(Math.max(-1, Math.min(1, (c - x) / a))) * 180 / Math.PI;
  const C = 180 - A - B;
  const vertices: NamedPoint[] = [{label: p.label, x: 0, y: 0}, {label: q.label, x: c, y: 0}, {label: r.label, x, y: h}];
  return { a, b, c, x, h, A, B, C, area: c * h / 2, s: (a+b+c)/2, vertices, centers: computeCenters(vertices) };
}

export function derivationSteps(topic: DerivationTopic, points: NamedPoint[], solidType: SolidType, height: number): DerivationStep[] {
  const t = triangleFrame(points);
  const step = (title: [string,string], explanation: [string,string], latex: string): DerivationStep => ({title, explanation, latex});
  if (topic === "volume") {
    const area = polygonArea(points), vol = area * height;
    return [
      step(["確認底面", "Identify the base"], ["Δ 表示目前底面的面積，h 表示兩個平行平面之間的垂直距離。", "Δ is the current base area; h is the perpendicular distance between parallel planes."], `\\Delta=${f(area)}`),
      step(["建立垂直高度", "Construct the perpendicular height"], ["立體由底面向上建立；h 不是斜邊長。", "Build the solid above the base; h is not a sloping edge length."], `h=${f(height)}`),
      step(["觀察平行截面", "Observe parallel cross-sections"], [solidType === "prism" ? "柱體的平行截面與底面全等，面積一直相同。" : "錐體的平行截面與底面相似。若距頂點是高度的一半，邊長是底面的一半，面積是四分之一。", solidType === "prism" ? "A prism's parallel cross-sections are congruent to its base and have equal area." : "A pyramid's parallel cross-sections are similar to its base. Halfway from the apex, lengths halve and area is one quarter."], solidType === "prism" ? `\\Delta_{\\text{section}}=\\Delta` : `\\Delta_{\\text{half-height}}=\\left(\\frac12\\right)^2\\Delta=\\frac14\\Delta`),
      step(["代入體積公式", "Substitute into the volume formula"], [solidType === "prism" ? "柱體體積等於底面積乘垂直高度。" : "使用標準錐體體積定理：同底、同高的錐體體積是柱體的三分之一。此動畫示範公式，並非三分之一係數的完整證明。", solidType === "prism" ? "Prism volume is base area times perpendicular height." : "By the standard pyramid-volume theorem, a pyramid is one third of a prism with equal base and height. This illustrates the formula, not a full proof of the factor 1/3."], solidType === "prism" ? `V=\\Delta h=${f(area)}\\times${f(height)}=${f(vol)}` : `V=\\frac13\\Delta h=\\frac13\\times${f(area)}\\times${f(height)}=${f(vol/3)}`),
    ];
  }
  if (!t) return [];
  const {a,b,c,x,h,A,B,area,s,centers} = t;
  switch(topic) {
    case "cosine": return [
      step(["定義邊與對角", "Define sides and opposite angles"], ["以 a、b、c 表示 A、B、C 的對邊；本教學圖把第一條邊放平，但不改變目前模型。", "a, b and c are opposite A, B and C. This teaching view rotates the first edge horizontally without changing the model."], `a=${f(a)},\\quad b=${f(b)},\\quad c=${f(c)}`),
      step(["作高線與有向投影", "Construct altitude and signed projection"], ["從 C 垂直落到底邊所在直線，垂足是 D。x 是從 A 沿 AB 方向量度的有向距離，鈍角時可為負。", "Drop the perpendicular from C to the line AB at D. x is the signed distance along AB from A; it can be negative for an obtuse A."], `x=b\\cos A=${f(x)},\\quad h=b\\sin A=${f(h)}`),
      step(["使用畢氏定理", "Apply Pythagoras"], ["在直角三角形 BDC 中，水平距離的平方是 (c−x)²；這也適用於垂足在邊外的情況。", "In right triangle BDC, the squared horizontal distance is (c−x)², also when D lies outside AB."], `a^2=(c-x)^2+h^2\\\\b^2=x^2+h^2`),
      step(["消去高並化簡", "Eliminate the altitude"], ["展開平方，利用 b²=x²+h²，再代入 x=b cos A。", "Expand the square, use b²=x²+h², then substitute x=b cos A."], `a^2=c^2-2cx+x^2+h^2\\\\a^2=b^2+c^2-2bc\\cos A`),
      step(["套用目前模型", "Apply to the current model"], ["A 是 b 與 c 的夾角；可倒轉公式求角度。", "A is the included angle between b and c; rearrange to find it."], `\\cos A=\\frac{b^2+c^2-a^2}{2bc}\\\\A=\\cos^{-1}\\!\\left(\\frac{${f(b)}^2+${f(c)}^2-${f(a)}^2}{2(${f(b)})(${f(c)})}\\right)\\approx${f(A)}^\\circ`),
    ];
    case "sine": return [
      step(["配對邊與對角", "Match sides and opposite angles"], ["同一對中的邊與角必須互相對應，而非相鄰。", "Each side must pair with its opposite angle, not an adjacent angle."], `a=${f(a)},\\quad A=${f(A)}^\\circ\\\\b=${f(b)},\\quad B=${f(B)}^\\circ`),
      step(["從 C 作垂線", "Drop an altitude from C"], ["兩個直角三角形共用同一條高 CD；垂足可在底邊的延長線上。", "The two right triangles share CD, which may meet an extension of the base."], `CD=h`),
      step(["用兩種方法表示高", "Express the same altitude twice"], ["sin(180°−θ)=sin θ，因此鈍角情況也成立。", "Since sin(180°−θ)=sin θ, this remains valid for obtuse angles."], `h=b\\sin A=a\\sin B`),
      step(["整理比例", "Rearrange the ratios"], ["除以 sin A sin B，再從另一頂點作高可加入 c/sin C。", "Divide by sin A sin B; an altitude from another vertex gives the third ratio."], `\\frac{a}{\\sin A}=\\frac{b}{\\sin B}=\\frac{c}{\\sin C}\\\\\\frac{${f(a)}}{\\sin ${f(A)}^\\circ}=\\frac{${f(b)}}{\\sin ${f(B)}^\\circ}\\approx${f(a/Math.sin(A*Math.PI/180))}`),
    ];
    case "area": return [
      step(["選擇底與夾角", "Choose base and included angle"], ["c 是底 AB，b 是 AC，A 是它們的夾角。", "c is base AB, b is AC, and A is their included angle."], `b=${f(b)},\\quad c=${f(c)},\\quad A=${f(A)}^\\circ`),
      step(["建立垂直高度", "Construct the altitude"], ["CD 與底邊所在直線垂直；斜邊 b 乘 sin A 才是高。", "CD is perpendicular to the line containing the base; b sin A is the altitude."], `h=b\\sin A=${f(h)}`),
      step(["由底乘高求面積", "Use half base times height"], ["Δ 表示三角形面積。底乘高的一半也適用於鈍角三角形。", "Δ denotes triangle area. Half base times height also works for obtuse triangles."], `\\Delta=\\frac12 ch=\\frac12 bc\\sin A`),
      step(["代入並核對", "Substitute and check"], ["同一面積亦可用另外兩組邊及夾角計算。", "The other two side-and-included-angle pairs give the same area."], `\\Delta=\\frac12(${f(b)})(${f(c)})\\sin ${f(A)}^\\circ=${f(area)}\\\\\\Delta=\\frac12 ab\\sin C=\\frac12 ac\\sin B`),
    ];
    case "heron": return [
      step(["三邊與半周長", "Three sides and semiperimeter"], ["只知道三邊仍能求面積。s 表示半周長，並不是其中一條邊。", "Three sides suffice to find area. s is the semiperimeter, not a side."], `s=\\frac{a+b+c}{2}=${f(s)}`),
      step(["把角度消去", "Eliminate the angle"], ["利用餘弦定理及面積公式，把面積改寫成三邊。", "Use the cosine rule and area formula to express area using the three sides."], `\\Delta^2=\\frac14 b^2c^2(1-\\cos^2 A)\\\\\\cos A=\\frac{b^2+c^2-a^2}{2bc}`),
      step(["利用平方差分解", "Factor a difference of squares"], ["將 16Δ² 的表達式分解；四個因子均由三邊組成。", "Factor the expression for 16Δ² into four factors of the side lengths."], `16\\Delta^2=4b^2c^2-(b^2+c^2-a^2)^2\\\\=(a+b+c)(-a+b+c)(a-b+c)(a+b-c)`),
      step(["代入半周長", "Substitute the semiperimeter"], ["四個因子依次是 2s、2(s−a)、2(s−b)、2(s−c)。面積取正平方根。", "The factors are 2s, 2(s−a), 2(s−b), 2(s−c). Take the positive root for area."], `\\Delta=\\sqrt{s(s-a)(s-b)(s-c)}\\\\=\\sqrt{${f(s)}(${f(s-a)})(${f(s-b)})(${f(s-c)})}=${f(area)}`),
    ];
    case "incenter": return [
      step(["作角平分線", "Construct angle bisectors"], ["將三角形的內角各分成兩個相等角；交點是內心 I。", "Bisect the interior angles; their common intersection is the incenter I."], `\\angle BAI=\\angle IAC=\\frac12 A`),
      step(["作垂線至三邊", "Drop perpendiculars to the sides"], ["I 到三邊所在直線的垂直距離相同；共同距離是內切圓半徑 r。", "The perpendicular distances from I to the three side lines are equal, giving the inradius r."], `d(I,AB)=d(I,BC)=d(I,CA)=r`),
      step(["面積分成三份", "Split the area into three triangles"], ["IA、IB、IC 把三角形分成三份，每份都以 r 為高。", "IA, IB and IC split the triangle into three parts, each with altitude r."], `\\Delta=\\frac12 ar+\\frac12 br+\\frac12 cr=rs`),
      step(["畫內切圓", "Draw the incircle"], ["以 I 為圓心、r 為半徑，圓與三邊相切。", "The circle centered at I with radius r is tangent to all three sides."], `r=\\frac{\\Delta}{s}=\\frac{${f(area)}}{${f(s)}}=${f(centers.inradius??0)}`),
    ];
    case "euler": {
      const eq = centers.eulerLine?.isEquilateral;
      return [
        step(["作中線找重心 G", "Draw medians to locate G"], ["中線連結頂點與對邊中點，重心把中線分成 2:1。", "Each median joins a vertex to the opposite midpoint; G divides it in a 2:1 ratio."], `AG:GM=2:1`),
        step(["作垂直平分線找外心 O", "Draw perpendicular bisectors to locate O"], ["O 到三個頂點距離相同，都是外接圓半徑 R。", "O is equidistant from the three vertices, at the circumradius R."], `OA=OB=OC=R=${f(centers.circumradius??0)}`),
        step(["作高線找垂心 H", "Draw altitudes to locate H"], ["高線由頂點垂直落到對邊所在直線；鈍角三角形的 H 可在三角形外。", "An altitude is perpendicular to the opposite side line; H may lie outside an obtuse triangle."], `AH\\perp BC,\\quad BH\\perp CA,\\quad CH\\perp AB`),
        step(["觀察 Euler 線", "Observe the Euler line"], [eq ? "正三角形中 O=G=H，因此 Euler 線沒有唯一方向，不能寫成 0:0 的比例。" : "G 位於 O 與 H 之間。圖形核對 O、G、H 共線及 OG:GH=1:2，這一步是性質的視覺演示。", eq ? "For an equilateral triangle O=G=H, so the Euler line has no unique direction; the ratio is not 0:0." : "G lies between O and H. The diagram verifies collinearity and OG:GH=1:2; this is a visual demonstration of the property."], eq ? `O=G=H` : `OG:GH=1:2\\\\OG=${f(centers.eulerLine?.og??0)},\\quad GH=${f(centers.eulerLine?.gh??0)}`),
        step(["九點圓心 N", "Nine-point center N"], ["N 是 OH 的中點。九點圓通過三邊中點、三個垂足以及各頂點與 H 的中點。", "N is the midpoint of OH. The circle passes through side midpoints, altitude feet and vertex–H midpoints."], `ON=NH,\\quad R_9=\\frac12R=${f((centers.circumradius??0)/2)}`),
      ];
    }
  }
}
