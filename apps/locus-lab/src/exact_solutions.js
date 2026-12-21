/*
 * 精確軌跡推導；此檔接在 base.js 後、原 solutionFor 被移除後，
 * 與其餘程式位於同一個 closure。只依賴 S.cfg 和 S.id。
 *
 * 數學邏輯：非水平、非垂直的 L: y=mx+k，設垂足 H=(a,b)，
 * 其中 a、b 是未知的垂足橫、縱坐標。由 H 在 L 及過 P=(x,y) 的
 * 垂線上，聯立 b=ma+k 和 b-y=(-1/m)(a-x)，得
 * a=(x+my-mk)/(1+m²)，b=(mx+m²y+k)/(1+m²)。
 * 再由兩點距離得到 PH²=(y-mx-k)²/(1+m²)。此結果在本檔中
 * 每次都由垂足及兩點距離推得，並非引用點到直線的距離公式。
 * 水平 L: H=(x,k)；垂直 L: H=(k,y)，兩者都不使用不存在的斜率。
 * 所有設定值先轉成約分後的 BigInt 有理數；根式提出完全平方因數。
 * 介面的坐標為一位小數、斜率及截距為 0.25 的倍數，因此可精確
 * 表示；容忍常見 JavaScript 浮點誤差，不把動點測量用作精確設定值。
 *
 * 執行內建測試：node /home/ubuntu/locus-app/exact_solutions.js
 */
const exactLocus = (() => {
  const abs = n => n < 0n ? -n : n;
  function gcd(a, b) {
    a = abs(a); b = abs(b);
    while (b) { const t = a % b; a = b; b = t; }
    return a;
  }
  function rat(n, d = 1n) {
    if (d === 0n) throw new Error('Zero denominator');
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d);
    return {n: n / g, d: d / g};
  }
  const ZERO = rat(0n), ONE = rat(1n), TWO = rat(2n), FOUR = rat(4n);
  function from(v) {
    if (v && typeof v === 'object' && typeof v.n === 'bigint') return v;
    if (typeof v === 'bigint') return rat(v);
    if (!Number.isFinite(v)) throw new Error('Expected finite numeric parameter');
    // Strip only binary-float noise; app parameters have at most two decimals.
    const s = Number(v.toPrecision(15)).toString().toLowerCase();
    const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(s);
    if (!match) throw new Error('Invalid numeric parameter: ' + s);
    const digits = match[2] + (match[3] || '');
    const power = Number(match[4] || 0) - (match[3] || '').length;
    let n = BigInt(digits) * (match[1] ? -1n : 1n), d = 1n;
    if (power >= 0) n *= 10n ** BigInt(power); else d = 10n ** BigInt(-power);
    return rat(n, d);
  }
  const add = (a, b) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
  const neg = a => rat(-a.n, a.d);
  const sub = (a, b) => add(a, neg(b));
  const mul = (a, b) => rat(a.n * b.n, a.d * b.d);
  const div = (a, b) => rat(a.n * b.d, a.d * b.n);
  const sq = a => mul(a, a);
  const eq = (a, b) => a.n === b.n && a.d === b.d;
  function tex(a) {
    if (a.d === 1n) return String(a.n);
    return (a.n < 0n ? '-' : '') + '\\frac{' + abs(a.n) + '}{' + a.d + '}';
  }
  function expr(terms) {
    let out = '';
    for (const [r, symbol] of terms) {
      if (r.n === 0n) continue;
      const negative = r.n < 0n, a = negative ? neg(r) : r;
      const body = (symbol && eq(a, ONE) ? '' : tex(a)) + symbol;
      out += (out ? (negative ? '-' : '+') : (negative ? '-' : '')) + body;
    }
    return out || '0';
  }
  const shift = (v, a) => expr([[ONE, v], [neg(a), '']]);
  const point = p => '(' + tex(p.x) + ',' + tex(p.y) + ')';
  const pointR = p => ({x: from(p.x), y: from(p.y)});
  const sqShift = (v,a) => a.n === 0n ? v + '^{2}' : '(' + shift(v,a) + ')^{2}';
  const sqdist = p => sqShift('x',p.x) + '+' + sqShift('y',p.y);
  const sqExpr = e => '(' + e + ')^{2}';
  const multiplyBy = (a, e) => eq(a, ONE) ? e : tex(a) + e;
  function line(L) {
    const m = from(L.m), k = from(L.k);
    const vertical = !!L.vertical;
    const E = vertical ? shift('x', k) : expr([[ONE, 'y'], [neg(m), 'x'], [neg(k), '']]);
    return {m, k, vertical, E, q: vertical ? ONE : add(ONE, sq(m))};
  }
  const lineEq = L => L.vertical ? 'x=' + tex(L.k) : 'y=' + expr([[L.m, 'x'], [L.k, '']]);
  const distanceSq = L => multiplyBy(div(ONE, L.q), sqExpr(L.E));
  function isqrt(n) {
    if (n < 0n) throw new Error('Negative square root');
    if (n < 2n) return n;
    let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
    for (;;) { const y = (x + n / x) >> 1n; if (y >= x) return x; x = y; }
  }
  // Extract square factors. For app inputs radicands are tiny. The bounded
  // trial loop avoids hanging on unusual giant external decimals; any remaining
  // factor stays under the root, preserving exactness even in that situation.
  function squareParts(n) {
    let outside = 1n, inside = 1n, rem = n;
    for (let p = 2n; p * p <= rem && p <= 100000n; p += (p === 2n ? 1n : 2n)) {
      let count = 0;
      while (rem % p === 0n) { rem /= p; count++; }
      if (count) {
        outside *= p ** BigInt(Math.floor(count / 2));
        if (count % 2) inside *= p;
      }
    }
    const r = isqrt(rem);
    if (r * r === rem) outside *= r; else inside *= rem;
    return {outside, inside};
  }
  // sqrt(a) as coefficient * sqrt(square-free integer), rationalized.
  function radical(a) {
    if (a.n < 0n) throw new Error('Negative radical');
    if (a.n === 0n) return {coefficient: ZERO, inside: 1n};
    const f = squareParts(a.n * a.d);
    return {coefficient: rat(f.outside, a.d), inside: f.inside};
  }
  function radicalTex(r) {
    if (r.coefficient.n === 0n) return '0';
    if (r.inside === 1n) return tex(r.coefficient);
    const c = r.coefficient, sign = c.n < 0n ? '-' : '';
    const n = abs(c.n), root = '\\sqrt{' + r.inside + '}';
    const top = (n === 1n ? '' : String(n)) + root;
    return sign + (c.d === 1n ? top : '\\frac{' + top + '}{' + c.d + '}');
  }
  function radicalTimes(r, e) {
    return eq(r.coefficient, ONE) && r.inside === 1n ? e : radicalTex(r) + e;
  }
  function footSteps(steps, L, index, tr) {
    const suffix = index ? '_{' + index + '}' : '';
    const H = 'H' + suffix, lineName = 'L' + suffix;
    const a = 'a' + suffix, b = 'b' + suffix;
    const subscript = index ? (index === 1 ? '₁' : '₂') : '';
    const HName = 'H' + subscript, LName = 'L' + subscript;
    const aName = 'a' + subscript, bName = 'b' + subscript;
    const PH = 'PH' + suffix;
    const addStep = (p, math) => steps.push({p, t: math});
    if (L.vertical) {
      addStep(tr('定直線是垂直線。過 P 的垂線是水平線，所以垂足的橫坐標等於直線的位置，縱坐標等於 P 的縱坐標。',
        'The fixed line is vertical. The perpendicular through P is horizontal, so the foot has the same x-coordinate as the line and the same y-coordinate as P.'),
        lineName + ':' + lineEq(L) + '\\quad ' + H + '=(' + tex(L.k) + ',y)');
      addStep(tr('由 P 與垂足的兩點距離，求出垂直線段長度的平方。',
        'Use the distance between P and the foot to find the squared length of the perpendicular segment.'),
        PH + '^{2}=' + sqExpr(shift('x', L.k)));
      return;
    }
    if (L.m.n === 0n) {
      addStep(tr('定直線是水平線。過 P 的垂線是垂直線，所以垂足的橫坐標等於 P 的橫坐標，縱坐標等於直線的截距。',
        'The fixed line is horizontal. The perpendicular through P is vertical, so the foot has the same x-coordinate as P and the y-coordinate of the line.'),
        lineName + ':' + lineEq(L) + '\\quad ' + H + '=(x,' + tex(L.k) + ')');
      addStep(tr('由 P 與垂足的兩點距離，求出垂直線段長度的平方。',
        'Use the distance between P and the foot to find the squared length of the perpendicular segment.'),
        PH + '^{2}=' + sqExpr(shift('y', L.k)));
      return;
    }
    const onLine = expr([[L.m, a], [L.k, '']]);
    addStep(tr('設 ' + HName + ' 為 P 在 ' + LName + ' 上的垂足；' + aName + ' 及 ' + bName + ' 分別是垂足未知的橫坐標及縱坐標。因垂足在定直線上，其坐標滿足直線方程。',
      'Let ' + HName + ' be the foot of the perpendicular from P to ' + LName + '. Its unknown x-coordinate is ' + aName + ' and its unknown y-coordinate is ' + bName + '. Because the foot lies on the fixed line, its coordinates satisfy the line equation.'),
      lineName + ':' + lineEq(L) + '\\quad ' + H + '=(' + a + ',' + b + ')\\quad ' + b + '=' + onLine);
    const slope = neg(div(ONE, L.m));
    addStep(tr('過 P 的垂線斜率是定直線斜率的負倒數。垂足亦在這條垂線上，將其坐標代入垂線方程；即使 P 在定直線上，這條垂線仍然存在。',
      'The slope of the perpendicular through P is the negative reciprocal of the fixed line’s slope. The foot also lies on this perpendicular, so substitute its coordinates into the perpendicular’s equation. The perpendicular still exists when P lies on the fixed line.'),
      'm_{\\text{' + tr('垂線', 'perpendicular') + '}}=' + tex(slope) + '\\quad ' + b + '-y=' + tex(slope) + '(' + a + '-x)');
    addStep(tr('把定直線上的 ' + bName + ' 表達式代入垂線方程，消去 ' + bName + '。',
      'Substitute the expression for ' + bName + ' from the fixed line equation into the perpendicular equation, eliminating ' + bName + '.'),
      onLine + '-y=' + tex(slope) + '(' + a + '-x)');
    const hx = expr([[div(ONE, L.q), 'x'], [div(L.m, L.q), 'y'], [neg(div(mul(L.m, L.k), L.q)), '']]);
    const hy = expr([[div(L.m, L.q), 'x'], [div(sq(L.m), L.q), 'y'], [div(L.k, L.q), '']]);
    addStep(tr('聯立垂足滿足的兩條直線方程，消去 ' + bName + '，解出 ' + aName + '。',
      'Solve the two line equations satisfied by the foot simultaneously: eliminate ' + bName + ' and solve for ' + aName + '.'),
      tex(L.q) + a + '=' + expr([[ONE, 'x'], [L.m, 'y'], [neg(mul(L.m, L.k)), '']]) + '\\quad ' + a + '=' + hx);
    addStep(tr('把求得的 ' + aName + ' 代回定直線方程，求出 ' + bName + '，得到垂足坐標。',
      'Substitute ' + aName + ' back into the fixed line equation to find ' + bName + ', giving the coordinates of the foot.'),
      b + '=' + hy + '\\quad ' + H + '=(' + hx + ',' + hy + ')');
    addStep(tr('把垂足坐標代入兩點距離公式，平方後整理。',
      'Substitute the foot’s coordinates into the distance formula, square and simplify.'),
      PH + '^{2}=(x-(' + hx + '))^{2}+(y-(' + hy + '))^{2}=' + distanceSq(L));
  }
  // Reduce an equation ax+by+c=0 to primitive integer coefficients.
  function primitive(a, b, c) {
    const lcm = (u, v) => u / gcd(u, v) * v;
    const den = lcm(lcm(a.d, b.d), c.d);
    let nums = [a, b, c].map(r => r.n * (den / r.d));
    const g = gcd(gcd(nums[0], nums[1]), nums[2]) || 1n;
    nums = nums.map(n => n / g);
    if ((nums[0] || nums[1] || nums[2]) < 0n) nums = nums.map(n => -n);
    return nums.map(n => rat(n));
  }
  // Clear denominators and common factors in a list of rational coefficients.
  function primitiveList(vals) {
    const lcm=(u,v)=>u/gcd(u,v)*v;
    const den=vals.reduce((v,r)=>lcm(v,r.d),1n);
    let ns=vals.map(r=>r.n*(den/r.d));
    const common=ns.reduce((v,n)=>gcd(v,n),0n)||1n;
    ns=ns.map(n=>n/common);
    const lead=ns.find(n=>n!==0n)||0n;
    if(lead<0n)ns=ns.map(n=>-n);
    return ns.map(n=>rat(n));
  }
  function parabolaSimplified(F,L) {
    let aa,bb,cc,dd,ee,ff;
    const base=add(sq(F.x),sq(F.y));
    if(L.vertical){
      aa=ZERO;bb=ZERO;cc=ONE;
      dd=mul(TWO,sub(L.k,F.x));ee=neg(mul(TWO,F.y));ff=sub(base,sq(L.k));
    } else {
      aa=div(ONE,L.q);bb=div(mul(TWO,L.m),L.q);cc=div(sq(L.m),L.q);
      dd=sub(neg(mul(TWO,F.x)),div(mul(TWO,mul(L.m,L.k)),L.q));
      ee=add(neg(mul(TWO,F.y)),div(mul(TWO,L.k),L.q));ff=sub(base,div(sq(L.k),L.q));
    }
    [aa,bb,cc,dd,ee,ff]=primitiveList([aa,bb,cc,dd,ee,ff]);
    return expr([[aa,'x^{2}'],[bb,'xy'],[cc,'y^{2}']])+'='+expr([[neg(dd),'x'],[neg(ee),'y'],[neg(ff),'']]);
  }
  function solve(state) {
    const c = state.cfg, id = state.id;
    // English is opt-in; missing or other language values retain the original Chinese output.
    const tr = (zh, en) => state.lang === 'en' ? en : zh;
    const steps = [], addStep = (p, t) => steps.push({p, t});
    let answer = '', desc = '', extra = '';
    if (id === 1) {
      const A = pointR(c.A), r = from(c.r);
      addStep(tr('設動點為 P；以下列出定點及固定半徑。', 'Let P be the moving point. The fixed point and radius are shown below.'), 'P=(x,y)\\quad A=' + point(A) + '\\quad r=' + tex(r));
      addStep(tr('由兩點距離及題目條件，寫出等式。', 'Apply the distance formula and the given condition to obtain the equation.'), 'PA=\\sqrt{' + sqdist(A) + '}=' + tex(r));
      answer = sqdist(A) + '=' + tex(sq(r));
      addStep(tr('兩邊平方並約簡，得到圓的方程。', 'Square both sides and simplify to obtain the equation of the circle.'), answer);
      desc = tr('P 的軌跡是以 A 為圓心、給定長度為半徑的圓（Circle）。', 'The locus of P is the circle with centre A and the given radius.');
    } else if (id === 2) {
      const A = pointR(c.A), B = pointR(c.B);
      addStep(tr('設動點為 P；兩個不同定點的坐標如下。', 'Let P be the moving point. The coordinates of the two distinct fixed points are shown below.'), 'P=(x,y)\\quad A=' + point(A) + '\\quad B=' + point(B));
      addStep(tr('兩段距離相等；由兩點距離公式，將兩邊平方。', 'The two distances are equal. Apply the distance formula and square both sides.'), 'PA=PB\\quad ' + sqdist(A) + '=' + sqdist(B));
      const a = mul(TWO, sub(B.x, A.x)), b = mul(TWO, sub(B.y, A.y));
      const v = sub(add(sq(B.x), sq(B.y)), add(sq(A.x), sq(A.y)));
      const [pa, pb, pc] = primitive(a, b, neg(v));
      answer = expr([[pa, 'x'], [pb, 'y']]) + '=' + tex(neg(pc));
      addStep(tr('展開、約去兩邊的平方項，再約簡係數。', 'Expand, cancel the squared terms on both sides, and simplify the coefficients.'), answer);
      desc = tr('P 的軌跡是線段 AB 的垂直平分線（Perpendicular Bisector）。', 'The locus of P is the perpendicular bisector of the line segment AB.');
      extra = tr('直線上的點到 A、B 的距離相等，直線亦經過 AB 的中點。', 'Every point on this line is equidistant from A and B, and the line passes through the midpoint of AB.');
    } else if (id === 3) {
      const L = line(c.L1), d = from(c.d);
      addStep(tr('設動點為 P，並列出定直線和固定距離。', 'Let P be the moving point, and write down the fixed line and distance.'), 'P=(x,y)\\quad L:' + lineEq(L) + '\\quad d=' + tex(d));
      footSteps(steps, L, '', tr);
      addStep(tr('按條件令垂直線段長度的平方等於固定距離的平方。', 'By the given condition, set the squared length of the perpendicular segment equal to the square of the fixed distance.'), 'PH^{2}=' + distanceSq(L) + '=' + tex(sq(d)));
      const offset = radical(mul(sq(d), L.q));
      answer = L.E + '=\\pm ' + radicalTex(offset);
      addStep(tr('取平方根時保留正、負兩個分支，得到兩條直線。', 'Taking square roots gives positive and negative branches, which must both be retained; these give two lines.'), answer);
      desc = tr('P 的軌跡是定直線兩側、與該直線平行且距離均為指定長度的兩條直線。', 'The locus of P consists of two lines parallel to the fixed line, one on each side, each at the specified distance.');
      extra = tr('正、負兩個分支都要保留。', 'Both the positive and negative branches must be retained.');
    } else if (id === 4) {
      const L = line(c.L1), R = line(c.L2), mid = div(add(L.k, R.k), TWO);
      addStep(tr('設動點為 P，列出兩條不同的平行定直線。', 'Let P be the moving point, and write down the two distinct fixed parallel lines.'), 'P=(x,y)\\quad L_{1}:' + lineEq(L) + '\\quad L_{2}:' + lineEq(R));
      footSteps(steps, L, 1, tr); footSteps(steps, R, 2, tr);
      addStep(tr('兩條垂直線段長度相等，故其平方相等；同斜率使平方式的係數相同。',
        'The perpendicular segments have equal lengths, so their squares are equal. The parallel lines give the same coefficient in both squared-distance expressions.'),
        'PH_{1}^{2}=PH_{2}^{2}\\quad ' + distanceSq(L) + '=' + distanceSq(R));
      answer = lineEq({...L, k: mid});
      addStep(tr('兩線不同，消去相同係數並解平方方程，只餘兩截距的中間位置。', 'Since the lines are distinct, cancel the common coefficient and solve the squared equation; only the line halfway between them remains.'), answer);
      desc = tr('P 的軌跡是兩條平行線正中間、與它們平行的一條直線。', 'The locus of P is the line halfway between the two parallel lines, parallel to both.');
      extra = tr('兩條定直線須是不同的平行線。', 'The two fixed lines must be distinct and parallel.');
    } else if (id === 5) {
      const L = line(c.L1), R = line(c.L2);
      addStep(tr('設動點為 P，列出兩條相交定直線。', 'Let P be the moving point, and write down the two intersecting fixed lines.'), 'P=(x,y)\\quad L_{1}:' + lineEq(L) + '\\quad L_{2}:' + lineEq(R));
      footSteps(steps, L, 1, tr); footSteps(steps, R, 2, tr);
      addStep(tr('由兩段垂線長度相等，令剛才求得的平方相等。',
        'The perpendicular segments have equal lengths, so set the squared lengths just obtained equal.'),
        'PH_{1}^{2}=PH_{2}^{2}\\quad ' + distanceSq(L) + '=' + distanceSq(R));
      const left = radicalTimes(radical(div(ONE, L.q)), '(' + L.E + ')');
      const right = radicalTimes(radical(div(ONE, R.q)), '(' + R.E + ')');
      answer = left + '=\\pm ' + right;
      addStep(tr('取平方根並保留正、負兩種可能；兩個分支就是兩條角平分線。', 'Take square roots and retain both the positive and negative possibilities; the two branches are the angle bisectors.'), answer);
      desc = tr('P 的軌跡是兩條相交直線的兩條角平分線（Angle Bisectors）。', 'The locus of P consists of the two angle bisectors of the intersecting lines.');
      extra = tr('兩條角平分線互相垂直；兩定直線的交點亦在軌跡上。', 'The two angle bisectors are perpendicular to each other, and the intersection of the fixed lines also lies on the locus.');
    } else if (id === 6) {
      const A = pointR(c.A), B = pointR(c.B);
      const mx = div(add(A.x, B.x), TWO), my = div(add(A.y, B.y), TWO);
      const ab2 = add(sq(sub(A.x, B.x)), sq(sub(A.y, B.y)));
      addStep(tr('設動點為 P；列出兩個不同定點，並先排除無法構成夾角的端點。',
        'Let P be the moving point. Write down the two distinct fixed points and first exclude the endpoints, where the angle is undefined.'),
        'P=(x,y)\\quad A=' + point(A) + '\\quad B=' + point(B) + '\\quad P\\neq A\\quad P\\neq B');
      addStep(tr('先考慮兩線段均非垂直線的情況。直角表示兩線段的斜率乘積為負一。',
        'First consider the case in which neither segment is vertical. A right angle means that the product of their slopes is negative one.'),
        'm_{AP}=\\frac{' + shift('y', A.y) + '}{' + shift('x', A.x) + '}\\quad m_{BP}=\\frac{' + shift('y', B.y) + '}{' + shift('x', B.x) + '}\\quad m_{AP}m_{BP}=-1');
      addStep(tr('消去分母並移項，得到不含分母的方程。',
        'Clear the denominators and rearrange to obtain an equation without denominators.'),
        '(' + shift('x', A.x) + ')(' + shift('x', B.x) + ')+(' + shift('y', A.y) + ')(' + shift('y', B.y) + ')=0');
      addStep(tr('若其中一段垂直，因端點已排除，上式恰好要求另一段水平；反過來亦然。因此垂直或水平情況也符合這個方程，毋須除以零。',
        'If one segment is vertical, the excluded endpoints ensure that the equation above requires the other segment to be horizontal, and conversely. Thus vertical and horizontal cases also satisfy this equation, without division by zero.'),
        'AP\\perp BP\\quad P\\neq A\\quad P\\neq B');
      const centre = {x: mx, y: my}, r2 = div(ab2, FOUR);
      addStep(tr('整理並配方；圓心為兩定點的中點，半徑為兩定點距離的一半。',
        'Rearrange and complete the square. The centre is the midpoint of the two fixed points, and the radius is half the distance between them.'),
        'M=' + point(centre) + '\\quad ' + sqdist(centre) + '=' + tex(r2));
      answer = sqdist(centre) + '=' + tex(r2) + '\\quad P\\neq A\\quad P\\neq B';
      desc = tr('P 的軌跡是以 AB 為直徑的圓，但不包括 A、B 兩點。', 'The locus of P is the circle with diameter AB, excluding A and B.');
      extra = tr('在 A 或 B，其中一條線段長度為零，夾角沒有定義；其餘圓上點均符合斜率垂直條件，包括一水平一垂直的情況。', 'At A or B, one segment has zero length and the angle is undefined. Every other point on the circle satisfies the perpendicularity condition, including cases where one segment is horizontal and the other vertical.');
    } else if (id === 7) {
      const F = pointR(c.F), L = line(c.L1);
      addStep(tr('設動點為 P；列出焦點和準線。焦點不在準線上。',
        'Let P be the moving point. Write down the focus and directrix; the focus does not lie on the directrix.'),
        'P=(x,y)\\quad F=' + point(F) + '\\quad L:' + lineEq(L));
      footSteps(steps, L, '', tr);
      addStep(tr('由兩點距離公式求焦距的平方；題目要求焦距等於垂線段長度。',
        'Use the distance formula to find the squared distance from P to the focus; the condition requires that distance to equal the length of the perpendicular segment.'),
        'PF^{2}=' + sqdist(F) + '\\quad PF=PH');
      const rawEquation = sqdist(F) + '=' + distanceSq(L);
      addStep(tr('兩段長度均非負，因此等長等價於平方相等；代入垂足結果。', 'Both lengths are non-negative, so they are equal if and only if their squares are equal. Substitute the result obtained from the foot.'), rawEquation);
      answer = parabolaSimplified(F,L);
      addStep(tr('展開、合併同類項，並把分母及公因數約去，得到精確的拋物線方程。', 'Expand, combine like terms, and clear denominators and common factors to obtain the exact equation of the parabola.'), answer);
      desc = tr('P 的軌跡是以 F 為焦點、L 為準線，向焦點一側開口的拋物線（Parabola）。', 'The locus of P is the parabola with focus F and directrix L, opening toward the focus.');
      extra = tr('焦點不可在準線上；頂點是焦點與它在準線上的垂足的中點。', 'The focus must not lie on the directrix. The vertex is the midpoint of the focus and its perpendicular foot on the directrix.');
    } else throw new Error('Unknown locus case: ' + id);
    return {steps, answer, desc, extra};
  }

  /* Node-only regression tests. The small expression evaluator independently
   * evaluates the produced TeX; geometry checks use direct coordinates. */
  function runTests() {
    const assert = require('node:assert/strict');
    const defaultCfg = id => {
      const c = {A:{x:-3,y:0}, B:{x:3,y:0}, F:{x:0,y:2}, r:3, d:2,
        L1:{m:0,k:0,vertical:false}, L2:{m:-1,k:1,vertical:false}};
      if (id===1) c.A={x:-1,y:0};
      if (id===2) {c.A={x:-3,y:-1}; c.B={x:3,y:1};}
      if (id===3) c.L1={m:.5,k:0,vertical:false};
      if (id===4) {c.L1={m:.5,k:-2,vertical:false}; c.L2={m:.5,k:2,vertical:false};}
      if (id===5) {c.L1={m:.5,k:0,vertical:false}; c.L2={m:-1,k:0,vertical:false};}
      if (id===7) {c.F={x:0,y:2}; c.L1={m:0,k:-2,vertical:false};}
      return c;
    };
    function value(src, x, y) {
      const tokens = src.match(/\\(?:frac|sqrt)|\d+(?:\.\d+)?|[xy()+\-{}^]/g) || [];
      assert.equal(tokens.join(''), src.replace(/\s/g,''), 'unsupported TeX: '+src);
      let i = 0;
      function group() {
        const open = tokens[i++]; assert.ok(open==='{' || open==='(');
        const v = sum(); assert.equal(tokens[i++], open==='{'?'}':')'); return v;
      }
      function atom() {
        const t = tokens[i++];
        if (t==='(' || t==='{') { i--; return group(); }
        if (t==='\\frac') return group()/group();
        if (t==='\\sqrt') return Math.sqrt(group());
        if (t==='x') return x; if (t==='y') return y;
        assert.ok(t && /^\d/.test(t), 'bad token '+t+' in '+src); return Number(t);
      }
      function power() { let v=atom(); if (tokens[i]==='^') {i++; v=Math.pow(v,atom());} return v; }
      function unary() { if (tokens[i]==='-') {i++; return -unary();} if (tokens[i]==='+') {i++; return unary();} return power(); }
      function product() {
        let v=unary();
        while (i<tokens.length && tokens[i]!==')' && tokens[i]!=='}' && tokens[i]!=='+' && tokens[i]!=='-') v*=unary();
        return v;
      }
      function sum() {
        let v=product();
        while (tokens[i]==='+' || tokens[i]==='-') {const op=tokens[i++]; v += (op==='+'?1:-1)*product();}
        return v;
      }
      const v=sum(); assert.equal(i,tokens.length,'unparsed '+src); return v;
    }
    function equationError(answer,x,y) {
      const equation=answer.split('\\quad')[0];
      const variants=equation.includes('\\pm') ? [equation.replace('\\pm','+'),equation.replace('\\pm','-')] : [equation];
      return Math.min(...variants.map(s=>{const p=s.split('='); assert.equal(p.length,2); return Math.abs(value(p[0],x,y)-value(p[1],x,y));}));
    }
    function assertOn(answer,p,label) {
      assert.ok(equationError(answer,p.x,p.y)<1e-8, label+' '+JSON.stringify(p)+' '+answer);
    }
    function signed(L,p) {return L.vertical ? p.x-L.k : (p.y-L.m*p.x-L.k)/Math.hypot(1,L.m);}
    function foot(L,p) {
      if(L.vertical) return {x:L.k,y:p.y};
      const a=(p.x+L.m*p.y-L.m*L.k)/(1+L.m*L.m);
      return {x:a,y:L.m*a+L.k};
    }
    function verifyFoot(result,L,index,p) {
      const suffix=index?'_{'+index+'}':'', mark='H'+suffix+'=(';
      const entry=result.steps.filter(s=>s.t.includes('\\quad '+mark)).pop();
      assert.ok(entry, 'missing foot coordinates '+mark);
      const match=entry.t.split('\\quad ').pop().match(/^H(?:_\{[12]\})?=\((.*),(.*)\)$/);
      assert.ok(match, 'bad foot output '+entry.t);
      const expectedFoot=foot(L,p);
      assert.ok(Math.abs(value(match[1],p.x,p.y)-expectedFoot.x)<1e-8,'foot x '+entry.t);
      assert.ok(Math.abs(value(match[2],p.x,p.y)-expectedFoot.y)<1e-8,'foot y '+entry.t);
      const distance=result.steps.find(s=>s.t.startsWith('PH'+suffix+'^{2}='));
      assert.ok(distance,'missing squared foot distance');
      const parts=distance.t.split('=').slice(1);
      const expectedDistance=(p.x-expectedFoot.x)**2+(p.y-expectedFoot.y)**2;
      for(const part of parts) assert.ok(Math.abs(value(part,p.x,p.y)-expectedDistance)<1e-8,'PH² '+distance.t);
      if(!L.vertical && L.m!==0) {
        const a='a'+suffix, b='b'+suffix, H='H'+suffix, lineName='L'+suffix;
        const converted=line(L), onLine=expr([[converted.m,a],[converted.k,'']]);
        const slope=neg(div(ONE,converted.m));
        const declaration=result.steps.findIndex(s=>s.t===lineName+':'+lineEq(converted)+'\\quad '+H+'=('+a+','+b+')\\quad '+b+'='+onLine);
        const perpendicular=result.steps.findIndex(s=>s.t.endsWith('\\quad '+b+'-y='+tex(slope)+'('+a+'-x)'));
        const substitution=result.steps.findIndex(s=>s.t===onLine+'-y='+tex(slope)+'('+a+'-x)');
        const elimination=result.steps.findIndex(s=>s.t.startsWith(tex(converted.q)+a+'=') && s.t.includes('\\quad '+a+'='));
        const coordinates=result.steps.findIndex(s=>s.t.startsWith(b+'=') && s.t.includes('\\quad '+mark));
        const distanceIndex=result.steps.indexOf(distance);
        assert.ok(declaration>=0 && declaration<perpendicular && perpendicular<substitution && substitution<elimination && elimination<coordinates && coordinates<distanceIndex,
          'missing or out-of-order line, perpendicular, substitution, elimination, coordinates or distance for '+H);
        const description=result.steps[declaration].p;
        assert.ok(/未知/.test(description) || /unknown/.test(description),'foot coordinates must be described as unknown');
        assert.ok(/橫坐標/.test(description) || /x-coordinate/.test(description),'missing x-coordinate meaning');
        assert.ok(/縱坐標/.test(description) || /y-coordinate/.test(description),'missing y-coordinate meaning');
        assert.ok(/聯立/.test(result.steps[elimination].p) || /simultaneously/.test(result.steps[elimination].p),'missing simultaneous-solving explanation');
        assert.ok(/代入/.test(result.steps[substitution].p) || /Substitute/.test(result.steps[substitution].p),'missing substitution explanation');
        // Evaluate every displayed line equation at independently calculated H.
        // Preserve TeX commands such as \\frac while replacing coordinate names.
        const putCoordinates=s=>s.replace(/\\[A-Za-z]+|[ab](?:_\{[12]\})?/g, token=>
          token===a ? '('+expectedFoot.x.toFixed(12)+')' : token===b ? '('+expectedFoot.y.toFixed(12)+')' : token);
        const checkEquation=s=>{
          const sides=putCoordinates(s).split('=');
          assert.equal(sides.length,2,'bad intermediate equation '+s);
          assert.ok(Math.abs(value(sides[0],p.x,p.y)-value(sides[1],p.x,p.y))<1e-8,'incorrect intermediate equation '+s);
        };
        checkEquation(result.steps[declaration].t.split('\\quad ').pop());
        checkEquation(result.steps[perpendicular].t.split('\\quad ').pop());
        checkEquation(result.steps[substitution].t);
        for(const equation of result.steps[elimination].t.split('\\quad ')) checkEquation(equation);
        checkEquation(result.steps[coordinates].t.split('\\quad ')[0]);
      }
    }
    // Translation changes prose and the perpendicular label only, never the
    // number/order of steps, equations, restrictions, or the final answer.
    function assertBilingual(id,cfg,zh=solve({id,cfg})) {
      const en=solve({id,cfg,lang:'en'});
      const label='case '+id;
      assert.ok(!/\p{Script=Han}/u.test(JSON.stringify(en)), label+' English output contains Chinese');
      assert.ok(!/參數|\bparamet(?:er|ric)/i.test(JSON.stringify([zh,en])),label+' output contains a forbidden method');
      assert.equal(en.answer,zh.answer,label+' answer differs');
      assert.equal(en.steps.length,zh.steps.length,label+' step count differs');
      assert.ok(en.desc && (!!en.extra === !!zh.extra),label+' description or extra differs');
      en.steps.forEach((step,i)=>{
        assert.ok(step.p && step.p!==zh.steps[i].p,label+' untranslated step '+i);
        assert.equal(step.t.replaceAll('m_{\\text{perpendicular}}','m_{\\text{垂線}}'),
          zh.steps[i].t,label+' formula differs in step '+i);
      });
      return en;
    }
    const expected = [null,'(x+1)^{2}+y^{2}=9','3x+y=0',
      'y-\\frac{1}{2}x=\\pm \\sqrt{5}','y=\\frac{1}{2}x',
      '\\frac{2\\sqrt{5}}{5}(y-\\frac{1}{2}x)=\\pm \\frac{\\sqrt{2}}{2}(y+x)',
      'x^{2}+y^{2}=9\\quad P\\neq A\\quad P\\neq B',
      'x^{2}=8y'];
    for(let id=1;id<=7;id++) {
      const result=solve({id,cfg:defaultCfg(id)});
      assert.equal(result.answer,expected[id], 'default case '+id);
      assert.ok(result.steps.length>=3 && result.steps.every(s=>typeof s.p==='string' && typeof s.t==='string'));
      assert.ok(result.desc && typeof result.extra==='string');
      const all=JSON.stringify(result);
      assert.ok(!/NaN|Infinity|undefined|≈/.test(all), 'invalid or approximate exact output');
      assert.deepEqual(solve({id,cfg:defaultCfg(id),lang:'zh'}),result,'explicit Chinese '+id);
      assert.deepEqual(solve({id,cfg:defaultCfg(id),lang:'other'}),result,'language fallback '+id);
      assertBilingual(id,defaultCfg(id),result);
    }
    // Exercise horizontal, vertical and oblique feet, including both lines in
    // every valid orientation pairing for the intersecting-lines case.
    const orientations=[
      {m:0,k:-2,vertical:false},
      {m:0,k:-2,vertical:true},
      {m:.5,k:-2,vertical:false}
    ];
    const probe={x:1.3,y:-.7};
    for(const L of orientations) {
      for(const id of [3,4,7]) {
        const cfg=defaultCfg(id);
        cfg.L1={...L}; cfg.L2={...L,k:2}; cfg.F={x:3,y:4};
        const zh=solve({id,cfg}), en=assertBilingual(id,cfg,zh);
        for(const result of [zh,en]) {
          verifyFoot(result,cfg.L1,id===4?1:'',probe);
          if(id===4) verifyFoot(result,cfg.L2,2,probe);
        }
        const labelCount=en.steps.filter(s=>s.t.includes('m_{\\text{perpendicular}}')).length;
        assert.equal(labelCount,!L.vertical && L.m!==0?(id===4?2:1):0,'perpendicular label case '+id);
      }
      for(const R of orientations) {
        if((L.vertical && R.vertical) || (!L.vertical && !R.vertical && L.m===0 && R.m===0)) continue;
        const cfg=defaultCfg(5);
        cfg.L1={...L}; cfg.L2={...R,k:1};
        if(!L.vertical && !R.vertical && L.m===R.m) cfg.L2.m=1.25;
        const zh=solve({id:5,cfg}), en=assertBilingual(5,cfg,zh);
        for(const result of [zh,en]) {
          verifyFoot(result,cfg.L1,1,probe); verifyFoot(result,cfg.L2,2,probe);
        }
        const expectedLabels=[cfg.L1,cfg.L2].filter(line=>!line.vertical && line.m!==0).length;
        assert.equal(en.steps.filter(s=>s.t.includes('m_{\\text{perpendicular}}')).length,expectedLabels,'case 5 perpendicular labels');
      }
    }
    // Named examples: oblique lines with non-zero intercepts, P on/off a line,
    // and separate H1/H2 coordinates for parallel and intersecting lines.
    const example=defaultCfg(3);
    example.L1={m:2,k:1,vertical:false}; example.d=2;
    for(const lang of ['zh','en']) {
      const one=solve({id:3,cfg:example,lang});
      assert.equal(one.answer,'y-2x-1=\\pm 2\\sqrt{5}');
      assert.ok(one.steps.some(s=>s.t==='L:y=2x+1\\quad H=(a,b)\\quad b=2a+1'));
      assert.ok(one.steps.some(s=>s.t==='2a+1-y=-\\frac{1}{2}(a-x)'));
      assert.ok(one.steps.some(s=>s.t==='5a=x+2y-2\\quad a=\\frac{1}{5}x+\\frac{2}{5}y-\\frac{2}{5}'));
      verifyFoot(one,example.L1,'',{x:1,y:0});
      verifyFoot(one,example.L1,'',{x:1,y:3}); // P lies on L.
      const d1=one.steps.find(s=>s.t.startsWith('PH^{2}=')).t.split('=').pop();
      assert.ok(Math.abs(value(d1,1,0)-9/5)<1e-10,'specific oblique PH²');
      const parallel={...example,L2:{m:2,k:-4,vertical:false}};
      const four=solve({id:4,cfg:parallel,lang});
      assert.equal(four.answer,'y=2x-\\frac{3}{2}');
      assert.ok(four.steps.some(s=>s.t==='2a_{1}+1-y=-\\frac{1}{2}(a_{1}-x)'));
      assert.ok(four.steps.some(s=>s.t==='2a_{2}-4-y=-\\frac{1}{2}(a_{2}-x)'));
      verifyFoot(four,parallel.L1,1,{x:1,y:0}); verifyFoot(four,parallel.L2,2,{x:1,y:0});
      const d4=four.steps.find(s=>s.t.startsWith('PH_{2}^{2}=')).t.split('=').pop();
      assert.ok(Math.abs(value(d4,1,0)-4/5)<1e-10,'specific parallel PH2²');
      const intersecting={...example,L2:{m:-1,k:2,vertical:false}};
      const five=solve({id:5,cfg:intersecting,lang});
      assert.equal(five.answer,'\\frac{\\sqrt{5}}{5}(y-2x-1)=\\pm \\frac{\\sqrt{2}}{2}(y+x-2)');
      assert.ok(five.steps.some(s=>s.t==='-a_{2}+2-y=1(a_{2}-x)'));
      verifyFoot(five,intersecting.L1,1,{x:1,y:0}); verifyFoot(five,intersecting.L2,2,{x:1,y:0});
      verifyFoot(five,intersecting.L1,1,{x:1/3,y:5/3}); verifyFoot(five,intersecting.L2,2,{x:1/3,y:5/3});
      const d5=five.steps.find(s=>s.t.startsWith('PH_{2}^{2}=')).t.split('=').pop();
      assert.ok(Math.abs(value(d5,1,0)-1/2)<1e-10,'specific intersecting PH2²');
      for(const L of [{m:0,k:-2,vertical:false},{m:0,k:-2,vertical:true}]) {
        const axis=solve({id:3,cfg:{...example,L1:L},lang});
        verifyFoot(axis,L,'',{x:1,y:-3});
        assert.ok(!axis.steps.some(s=>s.t.includes('m_{\\text{')),'axis case must not use a perpendicular slope');
        assert.ok(axis.steps.some(s=>s.t.includes(L.vertical?'H=(-2,y)':'H=(x,-2)')),'direct axis foot');
        const d=axis.steps.find(s=>s.t.startsWith('PH^{2}=')).t.split('=').pop();
        assert.equal(value(d,1,-3),L.vertical?9:1,'specific axis PH²');
      }
    }
    // Exact rational reduction and removal of ordinary binary-float noise.
    assert.equal(tex(from(.1+.2)), '\\frac{3}{10}');
    assert.equal(tex(from(-1.2)), '-\\frac{6}{5}');
    assert.equal(radicalTex(radical(from(1.25))), '\\frac{\\sqrt{5}}{2}');
    assert.equal(radicalTex(radical(from(2.25))), '\\frac{3}{2}');
    assert.equal(radicalTex(radical(rat(8n,5n))), '\\frac{2\\sqrt{10}}{5}');
    assert.equal(radicalTex(radical(rat(72n,25n))), '\\frac{6\\sqrt{2}}{5}');
    const c1=defaultCfg(1); c1.A={x:-1.1,y:.7}; c1.r=.25;
    const r1=solve({id:1,cfg:c1});
    assert.equal(r1.answer,'(x+\\frac{11}{10})^{2}+(y-\\frac{7}{10})^{2}=\\frac{1}{16}');
    assertOn(r1.answer,{x:-.85,y:.7},'case 1 arbitrary input');
    const c6=defaultCfg(6); c6.A={x:-1.1,y:2.3}; c6.B={x:2.2,y:-.4};
    const r6=solve({id:6,cfg:c6});
    assert.ok(r6.answer.includes('P\\neq A')&&r6.answer.includes('P\\neq B'));
    assert.ok(r6.steps[0].t.includes('A=(-\\frac{11}{10},\\frac{23}{10})'));
    assert.ok(r6.steps.some(s=>s.t.includes('m_{AP}m_{BP}=-1')));
    const a6={x:(c6.A.x+c6.B.x)/2,y:(c6.A.y+c6.B.y)/2};
    assertOn(r6.answer,{x:c6.A.x,y:c6.A.y},'case 6 underlying circle');
    assertOn(r6.answer,{x:a6.x+(c6.B.y-c6.A.y)/2,y:a6.y-(c6.B.x-c6.A.x)/2},'case 6');
    assertOn(r6.answer,{x:c6.A.x,y:c6.B.y},'case 6 AP vertical BP horizontal');
    assertOn(r6.answer,{x:c6.B.x,y:c6.A.y},'case 6 BP vertical AP horizontal');
    assert.ok(equationError(r6.answer,a6.x,a6.y)>1e-5,'case 6 centre not in circle');
    const c2=defaultCfg(2); c2.A={x:-1.1,y:2.3}; c2.B={x:2.2,y:-.4};
    const r2=solve({id:2,cfg:c2});
    assert.equal(r2.answer,'22x-18y=-5');
    assertOn(r2.answer,{x:(c2.A.x+c2.B.x)/2,y:(c2.A.y+c2.B.y)/2},'case 2 midpoint');
    let seed=123456789; const rand=()=>{seed=(1664525*seed+1013904223)>>>0; return seed/4294967296;};
    const pick=a=>a[Math.floor(rand()*a.length)];
    const slopes=[-3,-1.75,-1,-.5,0,.25,.5,1,2.25,3];
    for(let test=0;test<250;test++) {
      const coordinate=()=> (Math.floor(rand()*121)-60)/10;
      const A={x:coordinate(),y:coordinate()};
      let B={x:coordinate(),y:coordinate()};
      if(A.x===B.x && A.y===B.y) B={x:B.x+1,y:B.y};
      const cfg=defaultCfg(1); cfg.A=A; cfg.B=B; cfg.r=(Math.floor(rand()*20)+1)/4;
      const c1result=solve({id:1,cfg}), c1answer=c1result.answer;
      assertBilingual(1,cfg,c1result);
      const angle=rand()*Math.PI*2;
      assertOn(c1answer,{x:A.x+cfg.r*Math.cos(angle),y:A.y+cfg.r*Math.sin(angle)},'case 1 random');
      const M={x:(A.x+B.x)/2,y:(A.y+B.y)/2}, dx=B.x-A.x,dy=B.y-A.y;
      const c2result=solve({id:2,cfg}), c2answer=c2result.answer;
      assertBilingual(2,cfg,c2result);
      assertOn(c2answer,{x:M.x+dy*.37,y:M.y-dx*.37},'case 2 random');
      const c6result=solve({id:6,cfg}), c6answer=c6result.answer;
      assertBilingual(6,cfg,c6result);
      assertOn(c6answer,{x:M.x+dy/2,y:M.y-dx/2},'case 6 random');
      assert.ok(c6answer.includes('P\\neq A')&&c6answer.includes('P\\neq B'));
      if(dx!==0 && dy!==0) {
        assertOn(c6answer,{x:A.x,y:B.y},'case 6 vertical-horizontal random');
        assertOn(c6answer,{x:B.x,y:A.y},'case 6 horizontal-vertical random');
      }
    }
    for(let test=0;test<250;test++) {
      const vertical=test%4===0, horizontal=test%4===1;
      const m=horizontal?0:pick(slopes), k=(Math.floor(rand()*33)-16)/4;
      const L={m,k,vertical};
      const d=(Math.floor(rand()*16)+1)/4;
      const cfg=defaultCfg(3); cfg.L1=L; cfg.d=d;
      const result3=solve({id:3,cfg}), a3=result3.answer;
      const en3=assertBilingual(3,cfg,result3);
      const u=(rand()-.5)*10;
      for(const result of [result3,en3]) verifyFoot(result,L,'',{x:u,y:u+.73});
      for(const sign of [-1,1]) {
        const p=vertical ? {x:k+sign*d,y:u} : {x:u,y:m*u+k+sign*d*Math.hypot(1,m)};
        assertOn(a3,p,'case 3'); assert.ok(Math.abs(Math.abs(signed(L,p))-d)<1e-8);
      }
      assert.ok(equationError(a3,vertical?k:u,vertical?u:m*u+k)>1e-6,'case 3 excludes directrix');
      const k2=k+pick([-2,-1.25,.25,1,2]);
      cfg.L2={m,k:k2,vertical};
      const result4=solve({id:4,cfg}), a4=result4.answer, mid=(k+k2)/2;
      const en4=assertBilingual(4,cfg,result4);
      for(const result of [result4,en4]) {
        verifyFoot(result,L,1,{x:u,y:u+.73}); verifyFoot(result,cfg.L2,2,{x:u,y:u+.73});
      }
      assertOn(a4,vertical?{x:mid,y:u}:{x:u,y:m*u+mid},'case 4');
      let R;
      if(vertical) R={m:pick(slopes),k:k2,vertical:false};
      else if(test%3===0) R={m:0,k:k2,vertical:true};
      else {let m2=pick(slopes); if(m2===m) m2=m+0.25; R={m:m2,k:k2,vertical:false};}
      cfg.L2=R;
      const result5=solve({id:5,cfg}), a5=result5.answer;
      const en5=assertBilingual(5,cfg,result5);
      for(const result of [result5,en5]) {
        verifyFoot(result,L,1,{x:u,y:u+.73}); verifyFoot(result,R,2,{x:u,y:u+.73});
      }
      // Intersection plus points in each bisector's direction, using independently normalized normals.
      const n1=vertical?{x:1,y:0}: {x:-m/Math.hypot(1,m),y:1/Math.hypot(1,m)};
      const n2=R.vertical?{x:1,y:0}: {x:-R.m/Math.hypot(1,R.m),y:1/Math.hypot(1,R.m)};
      let intersection;
      if(vertical) intersection={x:k,y:R.m*k+R.k};
      else if(R.vertical) intersection={x:R.k,y:m*R.k+k};
      else {const xi=(R.k-k)/(m-R.m); intersection={x:xi,y:m*xi+k};}
      for(const sign of [-1,1]) {
        const nx=n1.x-sign*n2.x, ny=n1.y-sign*n2.y;
        const p={x:intersection.x+ny*1.37,y:intersection.y-nx*1.37};
        assertOn(a5,p,'case 5');
        assert.ok(Math.abs(Math.abs(signed(L,p))-Math.abs(signed(R,p)))<1e-8);
      }
      // A non-degenerate focus, including one-decimal negative coordinates.
      let F={x:(Math.floor(rand()*121)-60)/10,y:(Math.floor(rand()*121)-60)/10};
      if(Math.abs(signed(L,F))<.1) F=vertical?{x:k+1.2,y:-.7}:{x:-.7,y:m*(-.7)+k+1.2};
      cfg.F=F;
      const result7=solve({id:7,cfg}), a7=result7.answer, hf=foot(L,F), D=signed(L,F);
      const en7=assertBilingual(7,cfg,result7);
      for(const result of [result7,en7]) verifyFoot(result,L,'',{x:u,y:u+.73});
      const n=vertical?{x:1,y:0}:{x:-m/Math.hypot(1,m),y:1/Math.hypot(1,m)};
      const tangent={x:n.y,y:-n.x};
      const h=(u*u+D*D)/(2*D), p={x:hf.x+u*tangent.x+h*n.x,y:hf.y+u*tangent.y+h*n.y};
      assertOn(a7,p,'case 7');
      assert.ok(Math.abs(Math.hypot(p.x-F.x,p.y-F.y)-Math.abs(signed(L,p)))<1e-8);
      if(vertical || horizontal) {
        for(const id of [3,4,7]) {
          const safeCfg=id===4 ? {...cfg,L2:{m,k:k2,vertical}} : cfg;
          const s=JSON.stringify(solve({id,cfg:safeCfg}));
          assert.ok(!s.includes('m_{\\\\text{垂線}}'), 'no negative reciprocal for horizontal/vertical case '+id);
          assert.ok(!/NaN|Infinity/.test(s));
        }
      }
    }
    console.log('PASS: 7 bilingual defaults; named simultaneous-equation and two-foot examples; horizontal/vertical direct-foot tests; exact fractions/radicals; excluded endpoints; 250 randomized bilingual configurations per case; intermediate-equation checks for line-based cases.');
  }
  return {solve, runTests};
})();
function solutionFor() { return exactLocus.solve(S); }
// This guard does nothing in the browser. Run this source directly for tests.
if (typeof module !== 'undefined' && typeof require === 'function' && require.main === module) {
  exactLocus.runTests();
}
