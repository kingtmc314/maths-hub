// ============================================================
// HKDSE P&C + Probability Pure BigInt Exact Rational Engine
// Zero floating-point precision loss for counts & fractions.
// Supports n <= 170, full recursive-descent rational expressions,
// exact Bayes / Conditional / Venn, and Scenario Counting.
// Standard HKDSE LaTeX notation: {}^{n}P_{r}, {}^{n}C_{r}, {,}.
// ============================================================

export type Lang = 'zh' | 'en';

export const MAX_FACTORIAL_N = 170;

// ── Precomputed BigInt Factorials (0! .. 170!) ─────────────
const FACTORIAL_TABLE: bigint[] = [1n];
for (let i = 1; i <= MAX_FACTORIAL_N; i++) {
  FACTORIAL_TABLE.push(FACTORIAL_TABLE[i - 1] * BigInt(i));
}

// ── Pure BigInt Rational Arithmetic ────────────────────────
export interface BigRational {
  num: bigint;
  den: bigint; // always > 0n, reduced by gcd(|num|, den)
}

export function bigAbs(n: bigint): bigint {
  return n < 0n ? -n : n;
}

export function bigGcd(a: bigint, b: bigint): bigint {
  let x = bigAbs(a);
  let y = bigAbs(b);
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

export function reduceRational(num: bigint, den: bigint): BigRational {
  if (den === 0n) {
    throw new Error('不能除以 0 / Division by zero');
  }
  if (num === 0n) {
    return { num: 0n, den: 1n };
  }
  const sign = den < 0n ? -1n : 1n;
  const n = num * sign;
  const d = den * sign;
  const g = bigGcd(n, d);
  return { num: n / g, den: d / g };
}

export function rat(num: bigint | number, den: bigint | number = 1n): BigRational {
  return reduceRational(BigInt(num), BigInt(den));
}

export function addRat(a: BigRational, b: BigRational): BigRational {
  return reduceRational(a.num * b.den + b.num * a.den, a.den * b.den);
}

export function subRat(a: BigRational, b: BigRational): BigRational {
  return reduceRational(a.num * b.den - b.num * a.den, a.den * b.den);
}

export function mulRat(a: BigRational, b: BigRational): BigRational {
  return reduceRational(a.num * b.num, a.den * b.den);
}

export function divRat(a: BigRational, b: BigRational): BigRational {
  if (b.num === 0n) {
    throw new Error('不能除以 0 / Division by zero');
  }
  return reduceRational(a.num * b.den, a.den * b.num);
}

export function negRat(a: BigRational): BigRational {
  return { num: -a.num, den: a.den };
}

export function powRat(base: BigRational, exp: number): BigRational {
  if (!Number.isInteger(exp)) {
    throw new Error('次方指數必須為整數 / Exponent must be an integer');
  }
  if (Math.abs(exp) > 200) {
    throw new Error('次方指數須介乎 -200 至 200 / Exponent must be between -200 and 200');
  }
  if (exp === 0) {
    return { num: 1n, den: 1n };
  }
  let bNum = base.num;
  let bDen = base.den;
  let e = exp;
  if (e < 0) {
    if (bNum === 0n) {
      throw new Error('0 的負數次方無定義 / Zero cannot be raised to a negative power');
    }
    const tmp = bNum;
    bNum = bDen;
    bDen = tmp;
    e = -e;
  }
  let rNum = 1n;
  let rDen = 1n;
  let curNum = bNum;
  let curDen = bDen;
  while (e > 0) {
    if (e & 1) {
      rNum *= curNum;
      rDen *= curDen;
    }
    e >>= 1;
    if (e > 0) {
      curNum *= curNum;
      curDen *= curDen;
    }
  }
  return reduceRational(rNum, rDen);
}

export function compareRat(a: BigRational, b: BigRational): -1 | 0 | 1 {
  const diff = a.num * b.den - b.num * a.den;
  if (diff < 0n) return -1;
  if (diff > 0n) return 1;
  return 0;
}

export function isProbabilityValue(r: BigRational): boolean {
  return r.num >= 0n && r.num <= r.den;
}

// ── Core BigInt Combinatorics (n <= 170) ───────────────────
export function clampR(n: number, r: number): number {
  const safeN = Math.max(0, Math.min(MAX_FACTORIAL_N, Math.floor(Number.isFinite(n) ? n : 0)));
  const safeR = Math.floor(Number.isFinite(r) ? r : 0);
  return Math.max(0, Math.min(safeN, safeR));
}

export function factorialBig(n: number): bigint {
  if (!Number.isInteger(n) || n < 0 || n > MAX_FACTORIAL_N) {
    throw new Error(`階乘 n 必須是 0 至 ${MAX_FACTORIAL_N} 的整數 / n must be an integer from 0 to ${MAX_FACTORIAL_N}`);
  }
  return FACTORIAL_TABLE[n];
}

export function nPrBig(n: number, r: number): bigint {
  if (!Number.isInteger(n) || n < 0 || n > MAX_FACTORIAL_N) {
    throw new Error(`n 必須是 0 至 ${MAX_FACTORIAL_N} 的整數 / n must be an integer from 0 to ${MAX_FACTORIAL_N}`);
  }
  if (!Number.isInteger(r) || r < 0 || r > n) {
    throw new Error(`r (= ${r}) 必須介乎 0 至 n (= ${n}) / r (= ${r}) must be between 0 and n (= ${n})`);
  }
  let res = 1n;
  for (let i = 0; i < r; i++) {
    res *= BigInt(n - i);
  }
  return res;
}

export function nCrBig(n: number, r: number): bigint {
  if (!Number.isInteger(n) || n < 0 || n > MAX_FACTORIAL_N) {
    throw new Error(`n 必須是 0 至 ${MAX_FACTORIAL_N} 的整數 / n must be an integer from 0 to ${MAX_FACTORIAL_N}`);
  }
  if (!Number.isInteger(r) || r < 0 || r > n) {
    throw new Error(`r (= ${r}) 必須介乎 0 至 n (= ${n}) / r (= ${r}) must be between 0 and n (= ${n})`);
  }
  const k = Math.min(r, n - r);
  let res = 1n;
  for (let i = 1; i <= k; i++) {
    res = (res * BigInt(n - k + i)) / BigInt(i);
  }
  return res;
}

export function circularBig(n: number): bigint {
  if (!Number.isInteger(n) || n < 1 || n > MAX_FACTORIAL_N + 1) {
    throw new Error(`圓排列 n 必須是 1 至 ${MAX_FACTORIAL_N + 1} 的整數 / Circular n must be 1 to ${MAX_FACTORIAL_N + 1}`);
  }
  return factorialBig(n - 1);
}

// ── HKDSE Standard LaTeX & Number Formatting ───────────────
export function formatBigInt(n: bigint): string {
  const neg = n < 0n;
  const digits = (neg ? -n : n).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return neg ? `-${grouped}` : grouped;
}

/** Thousands separators wrapped in `{,}` so KaTeX renders tight textbook spacing */
export function formatBigIntLatex(n: bigint): string {
  const neg = n < 0n;
  const digits = (neg ? -n : n).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '{,}');
  return neg ? `-${grouped}` : grouped;
}

export function hkdseP(n: number | string, r: number | string): string {
  return `{}^{${n}}P_{${r}}`;
}

export function hkdseC(n: number | string, r: number | string): string {
  return `{}^{${n}}C_{${r}}`;
}

export function rationalToPlain(r: BigRational): string {
  if (r.den === 1n) return formatBigInt(r.num);
  return `${formatBigInt(r.num)}/${formatBigInt(r.den)}`;
}

export function rationalToCompactPlain(r: BigRational): string {
  if (r.den === 1n) return r.num.toString();
  return `${r.num.toString()}/${r.den.toString()}`;
}

export function rationalToLatex(r: BigRational): string {
  if (r.den === 1n) return formatBigIntLatex(r.num);
  if (r.num < 0n) {
    return `-\\frac{${formatBigIntLatex(-r.num)}}{${formatBigIntLatex(r.den)}}`;
  }
  return `\\frac{${formatBigIntLatex(r.num)}}{${formatBigIntLatex(r.den)}}`;
}

/** Exact BigInt decimal rounding without float conversion */
export function rationalToDecimal(r: BigRational, places = 6): string {
  if (r.num === 0n) return '0';
  const neg = r.num < 0n;
  const num = neg ? -r.num : r.num;
  const scale = 10n ** BigInt(places);
  const rounded = (num * scale + r.den / 2n) / r.den;
  const whole = rounded / scale;
  const frac = (rounded % scale).toString().padStart(places, '0').replace(/0+$/, '');
  const prefix = neg && (whole > 0n || frac.length > 0) ? '-' : '';
  return frac ? `${prefix}${formatBigInt(whole)}.${frac}` : `${prefix}${formatBigInt(whole)}`;
}

/** Formats very large or tiny rationals cleanly with scientific notation fallback */
export function rationalToSmartDecimal(r: BigRational, places = 6): string {
  if (r.num === 0n) return '0';
  const neg = r.num < 0n;
  const num = neg ? -r.num : r.num;
  const den = r.den;

  // Very large magnitude >= 10^15
  if (num / den >= 10n ** 15n) {
    const intPart = (num / den).toString();
    const exp = intPart.length - 1;
    const lead = `${intPart[0]}.${intPart.slice(1, 5)}`;
    return `${neg ? '-' : ''}${lead} × 10^${exp}`;
  }

  // Tiny non-zero magnitude < 10^-4 -> scientific notation
  if (num * 10000n < den) {
    const dDigits = den.toString().length;
    const nDigits = num.toString().length;
    let exp = Math.max(1, dDigits - nDigits);
    while (num * (10n ** BigInt(exp)) < den) exp++;
    while (exp > 0 && num * (10n ** BigInt(exp - 1)) >= den) exp--;
    const scale = 10n ** BigInt(exp + 4);
    const sig = (num * scale + den / 2n) / den;
    const sigStr = sig.toString();
    const lead = `${sigStr[0]}.${sigStr.slice(1, 5).replace(/0+$/, '') || '0'}`;
    return `${neg ? '-' : ''}${lead} × 10^-${exp}`;
  }

  return rationalToDecimal(r, places);
}

export function rationalToPercent(r: BigRational, places = 2): string {
  const pct = mulRat(r, rat(100n, 1n));
  if (pct.num !== 0n && bigAbs(pct.num) * (10n ** BigInt(places + 1)) < pct.den) {
    return `${rationalToSmartDecimal(pct, places)}%`;
  }
  return `${rationalToDecimal(pct, places)}%`;
}

// ── Recursive-Descent Exact Rational Expression Parser ─────
type TokenKind =
  | 'NUMBER'
  | 'FUNC_C'
  | 'FUNC_P'
  | 'OP_C'
  | 'OP_P'
  | 'PLUS'
  | 'MINUS'
  | 'MUL'
  | 'DIV'
  | 'POW'
  | 'BANG'
  | 'PERCENT'
  | 'LPAREN'
  | 'RPAREN'
  | 'COMMA'
  | 'EOF';

interface Token {
  kind: TokenKind;
  text: string;
  pos: number;
}

function normalizeInput(raw: string): string {
  return raw
    .replace(/[×·⋅]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—－]/g, '-')
    .replace(/＋/g, '+')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/，/g, ',')
    .replace(/！/g, '!')
    .replace(/％/g, '%')
    .replace(/\*\*/g, '^');
}

function tokenize(raw: string, lang: Lang): Token[] {
  const s = normalizeInput(raw);
  const tokens: Token[] = [];
  let i = 0;

  const peekNonSpace = (start: number): string => {
    let j = start;
    while (j < s.length && /\s/.test(s[j])) j++;
    return j < s.length ? s[j] : '';
  };

  while (i < s.length) {
    if (/\s/.test(s[i])) {
      i++;
      continue;
    }
    const ch = s[i];

    // Number (integer or decimal)
    if (/\d/.test(ch) || (ch === '.' && i + 1 < s.length && /\d/.test(s[i + 1]))) {
      const start = i;
      let hasDot = false;
      while (i < s.length && (/\d/.test(s[i]) || (!hasDot && s[i] === '.'))) {
        if (s[i] === '.') hasDot = true;
        i++;
      }
      tokens.push({ kind: 'NUMBER', text: s.slice(start, i), pos: start });
      continue;
    }

    // Identifiers: nCr, nPr, C, P (case-insensitive)
    if (/[a-zA-Z]/.test(ch)) {
      const start = i;
      while (i < s.length && /[a-zA-Z]/.test(s[i])) i++;
      const word = s.slice(start, i);
      const lower = word.toLowerCase();
      const nextChar = peekNonSpace(i);
      if (lower === 'c' || lower === 'ncr') {
        tokens.push({ kind: nextChar === '(' ? 'FUNC_C' : 'OP_C', text: word, pos: start });
        continue;
      }
      if (lower === 'p' || lower === 'npr') {
        tokens.push({ kind: nextChar === '(' ? 'FUNC_P' : 'OP_P', text: word, pos: start });
        continue;
      }
      throw new Error(
        lang === 'zh'
          ? `不支援的符號「${word}」（請使用 C(n,r)、P(n,r)、nCr、nPr、n!）`
          : `Unknown identifier "${word}" (use C(n,r), P(n,r), nCr, nPr, or n!)`,
      );
    }

    const pos = i;
    i++;
    switch (ch) {
      case '+': tokens.push({ kind: 'PLUS', text: ch, pos }); break;
      case '-': tokens.push({ kind: 'MINUS', text: ch, pos }); break;
      case '*': tokens.push({ kind: 'MUL', text: ch, pos }); break;
      case '/': tokens.push({ kind: 'DIV', text: ch, pos }); break;
      case '^': tokens.push({ kind: 'POW', text: ch, pos }); break;
      case '!': tokens.push({ kind: 'BANG', text: ch, pos }); break;
      case '%': tokens.push({ kind: 'PERCENT', text: ch, pos }); break;
      case '(': tokens.push({ kind: 'LPAREN', text: ch, pos }); break;
      case ')': tokens.push({ kind: 'RPAREN', text: ch, pos }); break;
      case ',': tokens.push({ kind: 'COMMA', text: ch, pos }); break;
      default:
        throw new Error(
          lang === 'zh'
            ? `無法識別字元「${ch}」（位置 ${pos + 1}）`
            : `Unexpected character "${ch}" at position ${pos + 1}`,
        );
    }
  }

  tokens.push({ kind: 'EOF', text: '', pos: s.length });
  return tokens;
}

export type ExprNode =
  | { kind: 'num'; raw: string; value: BigRational }
  | { kind: 'unary'; op: '+' | '-'; expr: ExprNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^'; left: ExprNode; right: ExprNode }
  | { kind: 'factorial'; expr: ExprNode }
  | { kind: 'percent'; expr: ExprNode }
  | { kind: 'comb'; n: ExprNode; r: ExprNode }
  | { kind: 'perm'; n: ExprNode; r: ExprNode }
  | { kind: 'group'; expr: ExprNode };

function decimalStringToRational(raw: string): BigRational {
  const parts = raw.split('.');
  if (parts.length === 1) {
    return { num: BigInt(parts[0]), den: 1n };
  }
  const whole = parts[0] || '0';
  const frac = parts[1] || '';
  const den = 10n ** BigInt(frac.length);
  const num = BigInt(whole + frac);
  return reduceRational(num, den);
}

class ExprParser {
  private tokens: Token[];
  private idx = 0;
  private lang: Lang;

  constructor(tokens: Token[], lang: Lang) {
    this.tokens = tokens;
    this.lang = lang;
  }

  private peek(): Token {
    return this.tokens[this.idx];
  }

  private consume(): Token {
    return this.tokens[this.idx++];
  }

  private expect(kind: TokenKind, expectedLabel: string): Token {
    const tok = this.peek();
    if (tok.kind !== kind) {
      throw new Error(
        this.lang === 'zh'
          ? `語法錯誤：預期「${expectedLabel}」，但遇到「${tok.text || '結尾'}」`
          : `Syntax error: expected "${expectedLabel}", got "${tok.text || 'end of input'}"`,
      );
    }
    return this.consume();
  }

  parse(): ExprNode {
    if (this.peek().kind === 'EOF') {
      throw new Error(this.lang === 'zh' ? '請輸入算式' : 'Please enter an expression');
    }
    const node = this.parseAddSub();
    if (this.peek().kind !== 'EOF') {
      throw new Error(
        this.lang === 'zh'
          ? `算式有多餘內容「${this.peek().text}」`
          : `Unexpected token "${this.peek().text}"`,
      );
    }
    return node;
  }

  private parseAddSub(): ExprNode {
    let left = this.parseMulDiv();
    while (this.peek().kind === 'PLUS' || this.peek().kind === 'MINUS') {
      const op = this.consume().kind === 'PLUS' ? '+' : '-';
      const right = this.parseMulDiv();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private canStartImplicitMul(tok: Token): boolean {
    return tok.kind === 'LPAREN' || tok.kind === 'FUNC_C' || tok.kind === 'FUNC_P';
  }

  private parseMulDiv(): ExprNode {
    let left = this.parseUnary();
    while (true) {
      const tok = this.peek();
      if (tok.kind === 'MUL' || tok.kind === 'DIV') {
        const op = this.consume().kind === 'MUL' ? '*' : '/';
        const right = this.parseUnary();
        left = { kind: 'binary', op, left, right };
      } else if (this.canStartImplicitMul(tok)) {
        const right = this.parseUnary();
        left = { kind: 'binary', op: '*', left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): ExprNode {
    const tok = this.peek();
    if (tok.kind === 'PLUS' || tok.kind === 'MINUS') {
      const op = this.consume().kind === 'PLUS' ? '+' : '-';
      return { kind: 'unary', op, expr: this.parseUnary() };
    }
    return this.parsePower();
  }

  private parsePower(): ExprNode {
    const base = this.parseCombInfix();
    if (this.peek().kind === 'POW') {
      this.consume();
      const exponent = this.parseUnary();
      return { kind: 'binary', op: '^', left: base, right: exponent };
    }
    return base;
  }

  private parseCombInfix(): ExprNode {
    let left = this.parsePostfix();
    while (this.peek().kind === 'OP_C' || this.peek().kind === 'OP_P') {
      const kind = this.consume().kind;
      const right = this.parsePostfix();
      left = kind === 'OP_C' ? { kind: 'comb', n: left, r: right } : { kind: 'perm', n: left, r: right };
    }
    return left;
  }

  private parsePostfix(): ExprNode {
    let node = this.parsePrimary();
    while (this.peek().kind === 'BANG' || this.peek().kind === 'PERCENT') {
      const kind = this.consume().kind;
      node = kind === 'BANG' ? { kind: 'factorial', expr: node } : { kind: 'percent', expr: node };
    }
    return node;
  }

  private parsePrimary(): ExprNode {
    const tok = this.peek();
    if (tok.kind === 'NUMBER') {
      this.consume();
      return { kind: 'num', raw: tok.text, value: decimalStringToRational(tok.text) };
    }
    if (tok.kind === 'FUNC_C' || tok.kind === 'FUNC_P') {
      const isC = this.consume().kind === 'FUNC_C';
      this.expect('LPAREN', '(');
      const nNode = this.parseAddSub();
      this.expect('COMMA', ',');
      const rNode = this.parseAddSub();
      this.expect('RPAREN', ')');
      return isC ? { kind: 'comb', n: nNode, r: rNode } : { kind: 'perm', n: nNode, r: rNode };
    }
    if (tok.kind === 'LPAREN') {
      this.consume();
      const inner = this.parseAddSub();
      this.expect('RPAREN', ')');
      return { kind: 'group', expr: inner };
    }
    throw new Error(
      this.lang === 'zh'
        ? `算式不完整：位置 ${tok.pos + 1} 遇到「${tok.text || '結尾'}」`
        : `Incomplete expression: unexpected "${tok.text || 'end of input'}" at position ${tok.pos + 1}`,
    );
  }
}

function toSafeInt(r: BigRational, label: string, lang: Lang): number {
  if (r.den !== 1n) {
    throw new Error(
      lang === 'zh'
        ? `${label} 必須為整數（現為 ${rationalToPlain(r)}）`
        : `${label} must be an integer (got ${rationalToPlain(r)})`,
    );
  }
  if (r.num < -1000000n || r.num > 1000000n) {
    throw new Error(
      lang === 'zh' ? `${label} 數值超出範圍` : `${label} is out of allowed integer range`,
    );
  }
  return Number(r.num);
}

export interface AtomicTermInfo {
  key: string;
  kind: 'comb' | 'perm' | 'factorial' | 'percent';
  n?: number;
  r?: number;
  latexSymbol: string;
  derivationLatex: string;
  value: BigRational;
}

export interface EvalStep {
  title: string;
  note: string;
  latex: string;
  accent: 'navy' | 'teal' | 'amber' | 'indigo' | 'rose';
}

export type ExpressionPattern =
  | { kind: 'single_perm'; n: number; r: number; value: bigint }
  | { kind: 'single_comb'; n: number; r: number; value: bigint }
  | { kind: 'single_fact'; n: number; value: bigint }
  | { kind: 'complement'; compValue: BigRational; targetValue: BigRational; compLatex: string }
  | { kind: 'disjoint_sum'; terms: { latex: string; value: BigRational }[]; total: BigRational }
  | { kind: 'prob_ratio'; numVal: BigRational; denVal: BigRational; prob: BigRational; numLatex: string; denLatex: string }
  | { kind: 'general'; value: BigRational };

export interface ExpressionEvalResult {
  rawInput: string;
  value: BigRational;
  isInteger: boolean;
  isProbability: boolean;
  exactPlain: string;
  exactLatex: string;
  expressionLatex: string;
  fullEquationLatex: string;
  decimal: string;
  percent: string;
  terms: AtomicTermInfo[];
  steps: EvalStep[];
  pattern: ExpressionPattern;
  ast: ExprNode;
}

function nodeToLatex(node: ExprNode, parentOp?: string): string {
  switch (node.kind) {
    case 'num':
      if (!node.raw.includes('.')) {
        return formatBigIntLatex(BigInt(node.raw));
      }
      return node.raw;
    case 'group':
      return `(${nodeToLatex(node.expr)})`;
    case 'unary':
      return `${node.op}${nodeToLatex(node.expr, 'unary')}`;
    case 'factorial': {
      const inner = node.expr;
      const needsParen =
        inner.kind === 'binary' || inner.kind === 'unary' || inner.kind === 'comb' || inner.kind === 'perm';
      const innerLatex = nodeToLatex(inner);
      return needsParen ? `(${innerLatex})!` : `${innerLatex}!`;
    }
    case 'percent': {
      const innerLatex = nodeToLatex(node.expr);
      return `${innerLatex}\\%`;
    }
    case 'comb': {
      const nLatex = unwrapGroupLatex(node.n);
      const rLatex = unwrapGroupLatex(node.r);
      return hkdseC(nLatex, rLatex);
    }
    case 'perm': {
      const nLatex = unwrapGroupLatex(node.n);
      const rLatex = unwrapGroupLatex(node.r);
      return hkdseP(nLatex, rLatex);
    }
    case 'binary': {
      if (node.op === '/') {
        return `\\frac{${unwrapGroupLatex(node.left)}}{${unwrapGroupLatex(node.right)}}`;
      }
      if (node.op === '^') {
        const base =
          node.left.kind === 'binary' || node.left.kind === 'unary'
            ? `(${nodeToLatex(node.left)})`
            : nodeToLatex(node.left);
        return `{${base}}^{${unwrapGroupLatex(node.right)}}`;
      }
      const l = nodeToLatex(node.left, node.op);
      const r = nodeToLatex(node.right, node.op);
      const sym = node.op === '*' ? ' \\times ' : node.op === '+' ? ' + ' : ' - ';
      const out = `${l}${sym}${r}`;
      if (parentOp === '*' && (node.op === '+' || node.op === '-')) {
        return `(${out})`;
      }
      return out;
    }
  }
}

function unwrapGroupLatex(node: ExprNode): string {
  if (node.kind === 'group') return nodeToLatex(node.expr);
  return nodeToLatex(node);
}

function substitutedLatex(node: ExprNode, evalNode: (n: ExprNode) => BigRational): string {
  switch (node.kind) {
    case 'num':
      return rationalToLatex(node.value);
    case 'comb':
    case 'perm':
    case 'factorial':
    case 'percent':
      return rationalToLatex(evalNode(node));
    case 'group':
      return `(${substitutedLatex(node.expr, evalNode)})`;
    case 'unary':
      return `${node.op}${substitutedLatex(node.expr, evalNode)}`;
    case 'binary': {
      if (node.op === '/') {
        const l = node.left.kind === 'group' ? node.left.expr : node.left;
        const r = node.right.kind === 'group' ? node.right.expr : node.right;
        return `\\frac{${substitutedLatex(l, evalNode)}}{${substitutedLatex(r, evalNode)}}`;
      }
      if (node.op === '^') {
        const baseVal = substitutedLatex(node.left, evalNode);
        const expVal = substitutedLatex(node.right, evalNode);
        const needsWrap = node.left.kind === 'binary' || evalNode(node.left).den !== 1n || evalNode(node.left).num < 0n;
        return `{${needsWrap ? `\\left(${baseVal}\\right)` : baseVal}}^{${expVal}}`;
      }
      const sym = node.op === '*' ? ' \\times ' : node.op === '+' ? ' + ' : ' - ';
      return `${substitutedLatex(node.left, evalNode)}${sym}${substitutedLatex(node.right, evalNode)}`;
    }
  }
}

function buildCombDerivation(n: number, r: number, val: bigint): string {
  const sym = hkdseC(n, r);
  if (r === 0 || r === n) return `${sym} = 1`;
  const k = Math.min(r, n - r);
  if (k <= 4 && n <= 60) {
    const numFactors = Array.from({ length: k }, (_, i) => formatBigIntLatex(BigInt(n - i))).join(' \\times ');
    return `${sym} = \\frac{${n}!}{${r}!\\,(${n}-${r})!} = \\frac{${numFactors}}{${k}!} = ${formatBigIntLatex(val)}`;
  }
  return `${sym} = \\frac{${n}!}{${r}!\\,${n - r}!} = ${formatBigIntLatex(val)}`;
}

function buildPermDerivation(n: number, r: number, val: bigint): string {
  const sym = hkdseP(n, r);
  if (r === 0) return `${sym} = 1`;
  if (r <= 6 && n <= 100) {
    const factors = Array.from({ length: r }, (_, i) => formatBigIntLatex(BigInt(n - i))).join(' \\times ');
    return `${sym} = \\frac{${n}!}{(${n}-${r})!} = ${factors} = ${formatBigIntLatex(val)}`;
  }
  return `${sym} = \\frac{${n}!}{${n - r}!} = ${formatBigIntLatex(val)}`;
}

function buildFactDerivation(n: number, val: bigint): string {
  if (n <= 1) return `${n}! = 1`;
  if (n <= 7) {
    const factors = Array.from({ length: n }, (_, i) => String(n - i)).join(' \\times ');
    return `${n}! = ${factors} = ${formatBigIntLatex(val)}`;
  }
  return `${n}! = ${formatBigIntLatex(val)}`;
}

export function evaluateExpression(rawInput: string, lang: Lang = 'zh'): ExpressionEvalResult {
  const tokens = tokenize(rawInput, lang);
  const ast = new ExprParser(tokens, lang).parse();

  const termMap = new Map<string, AtomicTermInfo>();
  const memo = new Map<ExprNode, BigRational>();

  const evalNode = (node: ExprNode): BigRational => {
    const cached = memo.get(node);
    if (cached) return cached;

    let res: BigRational;
    switch (node.kind) {
      case 'num':
        res = node.value;
        break;
      case 'group':
        res = evalNode(node.expr);
        break;
      case 'unary': {
        const inner = evalNode(node.expr);
        res = node.op === '-' ? negRat(inner) : inner;
        break;
      }
      case 'factorial': {
        const inner = evalNode(node.expr);
        const n = toSafeInt(inner, lang === 'zh' ? '階乘數值' : 'Factorial operand', lang);
        const val = factorialBig(n);
        res = { num: val, den: 1n };
        const key = `F:${n}`;
        if (!termMap.has(key)) {
          termMap.set(key, {
            key,
            kind: 'factorial',
            n,
            latexSymbol: `${n}!`,
            derivationLatex: buildFactDerivation(n, val),
            value: res,
          });
        }
        break;
      }
      case 'percent': {
        const inner = evalNode(node.expr);
        res = divRat(inner, { num: 100n, den: 1n });
        const sym = nodeToLatex(node);
        const key = `%:${sym}`;
        if (!termMap.has(key)) {
          termMap.set(key, {
            key,
            kind: 'percent',
            latexSymbol: sym,
            derivationLatex: `${sym} = \\frac{${nodeToLatex(node.expr)}}{100} = ${rationalToLatex(res)}`,
            value: res,
          });
        }
        break;
      }
      case 'comb': {
        const n = toSafeInt(evalNode(node.n), 'n', lang);
        const r = toSafeInt(evalNode(node.r), 'r', lang);
        const val = nCrBig(n, r);
        res = { num: val, den: 1n };
        const key = `C:${n},${r}`;
        if (!termMap.has(key)) {
          termMap.set(key, {
            key,
            kind: 'comb',
            n,
            r,
            latexSymbol: hkdseC(n, r),
            derivationLatex: buildCombDerivation(n, r, val),
            value: res,
          });
        }
        break;
      }
      case 'perm': {
        const n = toSafeInt(evalNode(node.n), 'n', lang);
        const r = toSafeInt(evalNode(node.r), 'r', lang);
        const val = nPrBig(n, r);
        res = { num: val, den: 1n };
        const key = `P:${n},${r}`;
        if (!termMap.has(key)) {
          termMap.set(key, {
            key,
            kind: 'perm',
            n,
            r,
            latexSymbol: hkdseP(n, r),
            derivationLatex: buildPermDerivation(n, r, val),
            value: res,
          });
        }
        break;
      }
      case 'binary': {
        const l = evalNode(node.left);
        const r = evalNode(node.right);
        switch (node.op) {
          case '+': res = addRat(l, r); break;
          case '-': res = subRat(l, r); break;
          case '*': res = mulRat(l, r); break;
          case '/': res = divRat(l, r); break;
          case '^': {
            const exp = toSafeInt(r, lang === 'zh' ? '指數' : 'Exponent', lang);
            res = powRat(l, exp);
            break;
          }
        }
        break;
      }
    }
    memo.set(node, res);
    return res;
  };

  const value = evalNode(ast);
  const terms = [...termMap.values()];
  const expressionLatex = nodeToLatex(ast);
  const exactLatex = rationalToLatex(value);
  const isInteger = value.den === 1n;
  const isProb = isProbabilityValue(value);

  // Detect visual pattern from AST
  const root = ast.kind === 'group' ? ast.expr : ast;
  let pattern: ExpressionPattern = { kind: 'general', value };
  if (root.kind === 'perm') {
    const n = toSafeInt(evalNode(root.n), 'n', lang);
    const r = toSafeInt(evalNode(root.r), 'r', lang);
    pattern = { kind: 'single_perm', n, r, value: value.num };
  } else if (root.kind === 'comb') {
    const n = toSafeInt(evalNode(root.n), 'n', lang);
    const r = toSafeInt(evalNode(root.r), 'r', lang);
    pattern = { kind: 'single_comb', n, r, value: value.num };
  } else if (root.kind === 'factorial') {
    const n = toSafeInt(evalNode(root.expr), 'n', lang);
    pattern = { kind: 'single_fact', n, value: value.num };
  } else if (
    root.kind === 'binary' &&
    root.op === '-' &&
    evalNode(root.left).num === 1n &&
    evalNode(root.left).den === 1n &&
    isProbabilityValue(evalNode(root.right))
  ) {
    pattern = {
      kind: 'complement',
      compValue: evalNode(root.right),
      targetValue: value,
      compLatex: nodeToLatex(root.right),
    };
  } else if (root.kind === 'binary' && root.op === '+') {
    const sumItems: { latex: string; value: BigRational }[] = [];
    const flattenAdd = (nd: ExprNode) => {
      if (nd.kind === 'binary' && nd.op === '+') {
        flattenAdd(nd.left);
        flattenAdd(nd.right);
      } else {
        sumItems.push({ latex: nodeToLatex(nd), value: evalNode(nd) });
      }
    };
    flattenAdd(root);
    pattern = { kind: 'disjoint_sum', terms: sumItems, total: value };
  } else if (root.kind === 'binary' && root.op === '/' && isProb) {
    pattern = {
      kind: 'prob_ratio',
      numVal: evalNode(root.left),
      denVal: evalNode(root.right),
      prob: value,
      numLatex: unwrapGroupLatex(root.left),
      denLatex: unwrapGroupLatex(root.right),
    };
  }

  // Build textbook steps
  const steps: EvalStep[] = [];
  const isSingleAtomic =
    root.kind === 'comb' || root.kind === 'perm' || root.kind === 'factorial' || root.kind === 'percent';

  if (isSingleAtomic && terms.length === 1) {
    const t0 = terms[0];
    steps.push({
      title: lang === 'zh' ? '套用標準公式展開' : 'Apply Standard Formula',
      note:
        t0.kind === 'comb'
          ? lang === 'zh'
            ? `從 ${t0.n} 個不同物件中無序選出 ${t0.r} 個，除以 ${t0.r}! 消除重複次序。`
            : `Choose ${t0.r} of ${t0.n} distinct items without order; divide by ${t0.r}! to remove reorderings.`
          : t0.kind === 'perm'
            ? lang === 'zh'
              ? `從 ${t0.n} 個不同物件中有序選出 ${t0.r} 個，每個位置可用選擇逐次減 1。`
              : `Arrange ${t0.r} of ${t0.n} distinct items in order; each slot has one fewer choice.`
            : t0.kind === 'factorial'
              ? lang === 'zh'
                ? `把全部 ${t0.n} 個相異物件排成一列。`
                : `Arrange all ${t0.n} distinct items in a line.`
              : lang === 'zh'
                ? '把百分數轉為最簡分數。'
                : 'Convert percentage into a reduced fraction.',
      latex: t0.derivationLatex,
      accent: t0.kind === 'comb' ? 'indigo' : 'teal',
    });
  } else {
    steps.push({
      title: lang === 'zh' ? '標準化 HKDSE 算式' : 'Canonical HKDSE Expression',
      note:
        lang === 'zh'
          ? '以純 BigInt 精確有理數解析，不經浮點近似。'
          : 'Parsed using exact BigInt rational arithmetic with zero floating-point loss.',
      latex: expressionLatex,
      accent: 'navy',
    });

    if (terms.length > 0) {
      terms.forEach((t, idx) => {
        steps.push({
          title:
            lang === 'zh'
              ? `計算第 ${idx + 1} 個計數項`
              : `Evaluate Term ${idx + 1}`,
          note:
            t.kind === 'comb'
              ? lang === 'zh' ? '組合（不計次序）' : 'Combination (order ignored)'
              : t.kind === 'perm'
                ? lang === 'zh' ? '排列（次序重要）' : 'Permutation (order matters)'
                : t.kind === 'factorial'
                  ? lang === 'zh' ? '全排列階乘' : 'Factorial'
                  : lang === 'zh' ? '百分數化為分數' : 'Percentage as fraction',
          latex: t.derivationLatex,
          accent: idx % 2 === 0 ? 'teal' : 'amber',
        });
      });
    }

    const subLatex = substitutedLatex(ast, evalNode);
    let cleanSubStep = `${subLatex} = ${exactLatex}`;
    if (root.kind === 'binary' && root.op === '-' && pattern.kind === 'complement') {
      cleanSubStep = `${subLatex} = 1 - ${rationalToLatex(pattern.compValue)} = ${exactLatex}`;
      if (subLatex === `1 - ${rationalToLatex(pattern.compValue)}`) {
        cleanSubStep = `1 - ${rationalToLatex(pattern.compValue)} = ${exactLatex}`;
      }
    } else if (root.kind === 'binary' && root.op === '/') {
      const lRat = evalNode(root.left);
      const rRat = evalNode(root.right);
      const midFrac = `\\frac{${rationalToLatex(lRat)}}{${rationalToLatex(rRat)}}`;
      cleanSubStep = subLatex === midFrac ? `${subLatex} = ${exactLatex}` : `${subLatex} = ${midFrac} = ${exactLatex}`;
    }

    if (cleanSubStep !== `${exactLatex} = ${exactLatex}`) {
      steps.push({
        title: lang === 'zh' ? '代入數值並約至最簡' : 'Substitute & Simplify to Exact Form',
        note:
          pattern.kind === 'complement'
            ? lang === 'zh'
              ? '運用餘事法：用 1 減去對立事件概率。'
              : 'Complement rule: subtract the complementary probability from 1.'
            : pattern.kind === 'disjoint_sum'
              ? lang === 'zh'
                ? '運用加法原理：把各互斥情況的方法數相加。'
                : 'Addition principle: sum the counts of mutually exclusive cases.'
              : lang === 'zh'
                ? '以最大公因數約分至最簡有理數。'
                : 'Reduce exact rational fraction via GCD.',
        latex: cleanSubStep,
        accent: 'indigo',
      });
    }
  }

  return {
    rawInput,
    value,
    isInteger,
    isProbability: isProb,
    exactPlain: rationalToPlain(value),
    exactLatex,
    expressionLatex,
    fullEquationLatex: `${expressionLatex} = ${exactLatex}`,
    decimal: rationalToSmartDecimal(value, 6),
    percent: rationalToPercent(value, 2),
    terms,
    steps,
    pattern,
    ast,
  };
}

// ── Probability Input Parser (decimal / % / fraction) ──────
export type ProbInputValue = string | BigRational | [number | bigint, number | bigint];

export function parseProbabilityInput(input: ProbInputValue, lang: Lang = 'zh'): BigRational {
  if (Array.isArray(input)) {
    const r = reduceRational(BigInt(input[0]), BigInt(input[1]));
    if (!isProbabilityValue(r)) {
      throw new Error(
        lang === 'zh'
          ? `概率必須介乎 0 與 1 之間（輸入值：${rationalToPlain(r)}）`
          : `Probability must be between 0 and 1 (got ${rationalToPlain(r)})`,
      );
    }
    return r;
  }
  if (typeof input === 'object' && input !== null && 'num' in input && 'den' in input) {
    const r = reduceRational(input.num, input.den);
    if (!isProbabilityValue(r)) {
      throw new Error(
        lang === 'zh'
          ? `概率必須介乎 0 與 1 之間（輸入值：${rationalToPlain(r)}）`
          : `Probability must be between 0 and 1 (got ${rationalToPlain(r)})`,
      );
    }
    return r;
  }

  const trimmed = normalizeInput(String(input)).trim();
  if (!trimmed) {
    throw new Error(lang === 'zh' ? '請輸入概率（例如 0.02、2% 或 1/50）' : 'Enter a probability (e.g. 0.02, 2%, or 1/50)');
  }

  let parsed: BigRational;

  const pctMatch = trimmed.match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*%$/);
  if (pctMatch) {
    const rawNum = pctMatch[1];
    if (rawNum.startsWith('-')) {
      throw new Error(lang === 'zh' ? '概率不可為負數' : 'Probability cannot be negative');
    }
    parsed = divRat(decimalStringToRational(rawNum.replace(/^\+/, '')), { num: 100n, den: 1n });
  } else {
    const fracMatch = trimmed.match(/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/);
    if (fracMatch) {
      const n = BigInt(fracMatch[1]);
      const d = BigInt(fracMatch[2]);
      parsed = reduceRational(n, d);
    } else {
      const decMatch = trimmed.match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))$/);
      if (!decMatch) {
        throw new Error(
          lang === 'zh'
            ? `無效的概率格式「${input}」（支援小數 0.02、百分數 2% 或分數 1/50）`
            : `Invalid probability "${input}" (accepts decimal 0.02, percent 2%, or fraction 1/50)`,
        );
      }
      if (trimmed.startsWith('-')) {
        throw new Error(lang === 'zh' ? '概率不可為負數' : 'Probability cannot be negative');
      }
      parsed = decimalStringToRational(trimmed.replace(/^\+/, ''));
    }
  }

  if (!isProbabilityValue(parsed)) {
    throw new Error(
      lang === 'zh'
        ? `概率必須介乎 0 與 1 之間（輸入值：${rationalToPlain(parsed)}）`
        : `Probability must lie between 0 and 1 (got ${rationalToPlain(parsed)})`,
    );
  }
  return parsed;
}

// ── Exact BigInt Bayes' Theorem ────────────────────────────
export interface BayesExactResult {
  pA: BigRational;
  pAc: BigRational;
  pBgivenA: BigRational;
  pBcGivenA: BigRational;
  pBgivenAc: BigRational;
  pBcGivenAc: BigRational;
  pAandB: BigRational;
  pAandBc: BigRational;
  pAcAndB: BigRational;
  pAcAndBc: BigRational;
  pB: BigRational;
  pBc: BigRational;
  pAgivenB: BigRational;
  pAcGivenB: BigRational;
  latex: string;
  decimal: string;
  percent: string;
  steps: EvalStep[];
}

export function bayesTheoremExact(
  pAInput: ProbInputValue,
  pBgivenAInput: ProbInputValue,
  pBgivenAcInput: ProbInputValue,
  lang: Lang = 'zh',
): BayesExactResult {
  const one = rat(1n, 1n);
  const pA = parseProbabilityInput(pAInput, lang);
  const pBgivenA = parseProbabilityInput(pBgivenAInput, lang);
  const pBgivenAc = parseProbabilityInput(pBgivenAcInput, lang);

  const pAc = subRat(one, pA);
  const pBcGivenA = subRat(one, pBgivenA);
  const pBcGivenAc = subRat(one, pBgivenAc);

  const pAandB = mulRat(pA, pBgivenA);
  const pAandBc = mulRat(pA, pBcGivenA);
  const pAcAndB = mulRat(pAc, pBgivenAc);
  const pAcAndBc = mulRat(pAc, pBcGivenAc);

  const pB = addRat(pAandB, pAcAndB);
  const pBc = subRat(one, pB);

  if (pB.num === 0n) {
    throw new Error(
      lang === 'zh'
        ? '全概率 P(B) = 0，因此條件概率 P(A | B) 無定義（不能除以 0）。'
        : 'Total probability P(B) = 0, so conditional probability P(A | B) is undefined.',
    );
  }

  const pAgivenB = divRat(pAandB, pB);
  const pAcGivenB = divRat(pAcAndB, pB);

  const steps: EvalStep[] = [
    {
      title: lang === 'zh' ? '寫出先驗概率與餘事件' : 'State Prior & Complement',
      note: lang === 'zh' ? '把輸入化為精確最簡分數，並由 P(A\') = 1 − P(A) 求對立事件。' : 'Convert inputs to exact reduced fractions and find P(A\') = 1 − P(A).',
      latex: `P(A) = ${rationalToLatex(pA)}, \\quad P(A') = 1 - ${rationalToLatex(pA)} = ${rationalToLatex(pAc)}`,
      accent: 'navy',
    },
    {
      title: lang === 'zh' ? '計算目標路徑 P(A ∩ B)' : 'Compute Target Path P(A ∩ B)',
      note: lang === 'zh' ? '沿樹狀圖「A → B」分支相乘（真陽性／目標分支）。' : 'Multiply along the A → B branch (true-positive / target path).',
      latex: `P(A \\cap B) = P(A) \\times P(B \\mid A) = ${rationalToLatex(pA)} \\times ${rationalToLatex(pBgivenA)} = ${rationalToLatex(pAandB)}`,
      accent: 'teal',
    },
    {
      title: lang === 'zh' ? '計算另一路徑 P(A\' ∩ B)' : 'Compute Competing Path P(A\' ∩ B)',
      note: lang === 'zh' ? '沿樹狀圖「A\' → B」分支相乘（假陽性／另一來源分支）。' : 'Multiply along the A\' → B branch (false-positive / competing source).',
      latex: `P(A' \\cap B) = P(A') \\times P(B \\mid A') = ${rationalToLatex(pAc)} \\times ${rationalToLatex(pBgivenAc)} = ${rationalToLatex(pAcAndB)}`,
      accent: 'amber',
    },
    {
      title: lang === 'zh' ? '全概率定理求 P(B)' : 'Total Probability P(B)',
      note: lang === 'zh' ? '將兩條通往 B 的互斥路徑相加，得到縮小後的樣本空間大小。' : 'Add the two disjoint paths leading to B to get the conditioned denominator.',
      latex: `P(B) = P(A \\cap B) + P(A' \\cap B) = ${rationalToLatex(pAandB)} + ${rationalToLatex(pAcAndB)} = ${rationalToLatex(pB)}`,
      accent: 'indigo',
    },
    {
      title: lang === 'zh' ? '貝葉斯定理求後驗概率 P(A | B)' : "Apply Bayes' Theorem for P(A | B)",
      note: lang === 'zh' ? '已知 B 發生後，樣本空間縮小為 B；目標路徑佔全部 B 路徑的比例即答案。' : 'Given B occurred, the sample space shrinks to B; take the target path’s share of P(B).',
      latex: `P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{${rationalToLatex(pAandB)}}{${rationalToLatex(pB)}} = ${rationalToLatex(pAgivenB)}`,
      accent: 'teal',
    },
  ];

  return {
    pA,
    pAc,
    pBgivenA,
    pBcGivenA,
    pBgivenAc,
    pBcGivenAc,
    pAandB,
    pAandBc,
    pAcAndB,
    pAcAndBc,
    pB,
    pBc,
    pAgivenB,
    pAcGivenB,
    latex: `P(A \\mid B) = ${rationalToLatex(pAgivenB)}`,
    decimal: rationalToSmartDecimal(pAgivenB, 6),
    percent: rationalToPercent(pAgivenB, 2),
    steps,
  };
}

// ── Exact BigInt Conditional Probability & Venn ────────────
export interface ConditionalVennResult {
  pA: BigRational;
  pB: BigRational;
  pAandB: BigRational;
  pAOnly: BigRational;
  pBOnly: BigRational;
  pAorB: BigRational;
  pNeither: BigRational;
  pAgivenB: BigRational | null;
  pBgivenA: BigRational | null;
  isIndependent: boolean;
  isMutuallyExclusive: boolean;
  steps: EvalStep[];
}

export function conditionalVennExact(
  pAInput: ProbInputValue,
  pBInput: ProbInputValue,
  pAandBInput: ProbInputValue,
  lang: Lang = 'zh',
): ConditionalVennResult {
  const one = rat(1n, 1n);
  const pA = parseProbabilityInput(pAInput, lang);
  const pB = parseProbabilityInput(pBInput, lang);
  const pAandB = parseProbabilityInput(pAandBInput, lang);

  const maxAllowed = compareRat(pA, pB) <= 0 ? pA : pB;
  const sumMinusOne = subRat(addRat(pA, pB), one);
  const minAllowed = sumMinusOne.num > 0n ? sumMinusOne : rat(0n, 1n);

  if (compareRat(pAandB, maxAllowed) > 0) {
    throw new Error(
      lang === 'zh'
        ? `交集 P(A ∩ B) 不能大於 min(P(A), P(B)) = ${rationalToPlain(maxAllowed)}`
        : `P(A ∩ B) cannot exceed min(P(A), P(B)) = ${rationalToPlain(maxAllowed)}`,
    );
  }
  if (compareRat(pAandB, minAllowed) < 0) {
    throw new Error(
      lang === 'zh'
        ? `交集 P(A ∩ B) 不能小於 P(A) + P(B) − 1 = ${rationalToPlain(minAllowed)}（否則聯集會超過 1）`
        : `P(A ∩ B) must be at least P(A) + P(B) − 1 = ${rationalToPlain(minAllowed)} so P(A ∪ B) ≤ 1`,
    );
  }

  const pAOnly = subRat(pA, pAandB);
  const pBOnly = subRat(pB, pAandB);
  const pAorB = subRat(addRat(pA, pB), pAandB);
  const pNeither = subRat(one, pAorB);
  const pAgivenB = pB.num > 0n ? divRat(pAandB, pB) : null;
  const pBgivenA = pA.num > 0n ? divRat(pAandB, pA) : null;

  const prodAB = mulRat(pA, pB);
  const isIndependent = compareRat(pAandB, prodAB) === 0;
  const isMutuallyExclusive = pAandB.num === 0n;

  const steps: EvalStep[] = [
    {
      title: lang === 'zh' ? '計算溫氏圖四個互斥區域' : 'Partition into Four Disjoint Venn Regions',
      note: lang === 'zh' ? '從 P(A) 與 P(B) 扣去重疊部分 P(A ∩ B)，確保不重複計算。' : 'Subtract overlap P(A ∩ B) from P(A) and P(B) to avoid double counting.',
      latex: `P(A \\setminus B) = ${rationalToLatex(pAOnly)}, \\quad P(A \\cap B) = ${rationalToLatex(pAandB)}, \\quad P(B \\setminus A) = ${rationalToLatex(pBOnly)}, \\quad P((A \\cup B)') = ${rationalToLatex(pNeither)}`,
      accent: 'navy',
    },
    {
      title: lang === 'zh' ? '加法定理求聯集 P(A ∪ B)' : 'Addition Theorem for P(A ∪ B)',
      note: lang === 'zh' ? '兩圓相加會把重疊區算兩次，所以須減回一次 P(A ∩ B)。' : 'Adding P(A) + P(B) counts the overlap twice, so subtract P(A ∩ B) once.',
      latex: `P(A \\cup B) = P(A) + P(B) - P(A \\cap B) = ${rationalToLatex(pA)} + ${rationalToLatex(pB)} - ${rationalToLatex(pAandB)} = ${rationalToLatex(pAorB)}`,
      accent: 'indigo',
    },
    {
      title: lang === 'zh' ? '條件概率（縮小樣本空間）' : 'Conditional Probability (Shrunk Sample Space)',
      note: lang === 'zh' ? 'P(A | B) 把樣本空間縮小到 B 內；P(B | A) 把樣本空間縮小到 A 內。' : 'P(A | B) restricts the sample space to B; P(B | A) restricts it to A.',
      latex:
        pAgivenB && pBgivenA
          ? `P(A \\mid B) = \\frac{${rationalToLatex(pAandB)}}{${rationalToLatex(pB)}} = ${rationalToLatex(pAgivenB)}, \\qquad P(B \\mid A) = \\frac{${rationalToLatex(pAandB)}}{${rationalToLatex(pA)}} = ${rationalToLatex(pBgivenA)}`
          : pAgivenB
            ? `P(A \\mid B) = \\frac{${rationalToLatex(pAandB)}}{${rationalToLatex(pB)}} = ${rationalToLatex(pAgivenB)}`
            : pBgivenA
              ? `P(B \\mid A) = \\frac{${rationalToLatex(pAandB)}}{${rationalToLatex(pA)}} = ${rationalToLatex(pBgivenA)}`
              : `P(A) = 0, \\quad P(B) = 0`,
      accent: 'teal',
    },
    {
      title: lang === 'zh' ? '獨立性與互斥性檢驗' : 'Independence & Mutual Exclusivity Test',
      note: isIndependent
        ? lang === 'zh'
          ? 'P(A ∩ B) = P(A)·P(B)，因此 A 與 B 互相獨立！'
          : 'P(A ∩ B) = P(A)·P(B), so A and B are independent!'
        : lang === 'zh'
          ? 'P(A ∩ B) ≠ P(A)·P(B)，因此 A 與 B 並非獨立事件。'
          : 'P(A ∩ B) ≠ P(A)·P(B), so A and B are NOT independent.',
      latex: `P(A) \\cdot P(B) = ${rationalToLatex(pA)} \\times ${rationalToLatex(pB)} = ${rationalToLatex(prodAB)} ${isIndependent ? '=' : '\\neq'} ${rationalToLatex(pAandB)} = P(A \\cap B)`,
      accent: isIndependent ? 'teal' : 'amber',
    },
  ];

  return {
    pA,
    pB,
    pAandB,
    pAOnly,
    pBOnly,
    pAorB,
    pNeither,
    pAgivenB,
    pBgivenA,
    isIndependent,
    isMutuallyExclusive,
    steps,
  };
}

// ── Exact BigInt Hypergeometric / Complement Sampling ──────
export type SamplingRule = 'at_least_one' | 'exactly_k' | 'all_target';

export interface SamplingProbResult {
  favourable: bigint;
  total: bigint;
  compBad?: bigint;
  prob: BigRational;
  compProb?: BigRational;
  latex: string;
  decimal: string;
  percent: string;
  steps: EvalStep[];
}

export function samplingProbabilityExact(
  totalN: number,
  targetA: number,
  drawR: number,
  rule: SamplingRule,
  exactK: number,
  lang: Lang = 'zh',
): SamplingProbResult {
  const n = Math.max(1, Math.min(MAX_FACTORIAL_N, Math.floor(totalN)));
  const a = clampR(n, targetA);
  const b = n - a;
  const r = clampR(n, drawR);
  const total = nCrBig(n, r);

  if (rule === 'at_least_one') {
    const compBad = r <= b ? nCrBig(b, r) : 0n;
    const favourable = total - compBad;
    const compProb = reduceRational(compBad, total);
    const prob = reduceRational(favourable, total);
    const steps: EvalStep[] = [
      {
        title: lang === 'zh' ? '總選法數（樣本空間）' : 'Total Selections (Sample Space)',
        note: lang === 'zh' ? `從全部 ${n} 件中任選 ${r} 件，不計次序。` : `Choose ${r} from all ${n} items without order.`,
        latex: `N(\\Omega) = ${hkdseC(n, r)} = ${formatBigIntLatex(total)}`,
        accent: 'navy',
      },
      {
        title: lang === 'zh' ? '對立事件：一件目標也沒有' : 'Complement: Zero Target Items',
        note:
          r <= b
            ? lang === 'zh'
              ? `全部 ${r} 件都從其餘 ${b} 件非目標物件中選出。`
              : `All ${r} items come from the ${b} non-target items.`
            : lang === 'zh'
              ? `非目標只有 ${b} 件，不足以選出 ${r} 件，因此必然至少抽中 1 件目標！`
              : `Only ${b} non-target items exist, fewer than ${r}, so getting 0 targets is impossible!`,
        latex:
          r <= b
            ? `P(E') = \\frac{${hkdseC(b, r)}}{${hkdseC(n, r)}} = \\frac{${formatBigIntLatex(compBad)}}{${formatBigIntLatex(total)}} = ${rationalToLatex(compProb)}`
            : `P(E') = 0`,
        accent: 'rose',
      },
      {
        title: lang === 'zh' ? '餘事法：1 − P(E\')' : "Complement Rule: 1 − P(E')",
        note: lang === 'zh' ? '比逐一分類相加「1件 + 2件 + ...」更快更不易出錯。' : 'Much faster and less error-prone than summing k = 1, 2, ... separately.',
        latex: `P(E) = 1 - P(E') = 1 - ${rationalToLatex(compProb)} = ${rationalToLatex(prob)}`,
        accent: 'teal',
      },
    ];
    return {
      favourable,
      total,
      compBad,
      prob,
      compProb,
      latex: `P(E) = ${rationalToLatex(prob)}`,
      decimal: rationalToSmartDecimal(prob, 6),
      percent: rationalToPercent(prob, 2),
      steps,
    };
  }

  const k = rule === 'all_target' ? r : clampR(Math.min(a, r), exactK);
  const other = r - k;
  const valid = k >= 0 && k <= a && other >= 0 && other <= b;
  const waysA = valid ? nCrBig(a, k) : 0n;
  const waysB = valid ? nCrBig(b, other) : 0n;
  const favourable = waysA * waysB;
  const prob = reduceRational(favourable, total);

  const steps: EvalStep[] = [
    {
      title: lang === 'zh' ? '有利結果數（乘法原理）' : 'Favourable Outcomes (Multiplication Principle)',
      note:
        valid
          ? lang === 'zh'
            ? `從 ${a} 件目標選 ${k} 件，同時從 ${b} 件非目標選 ${other} 件。`
            : `Choose ${k} from ${a} target items AND ${other} from ${b} non-target items.`
          : lang === 'zh'
            ? '無法同時滿足選取數量要求，有利結果數為 0。'
            : 'No selection satisfies these counts; favourable outcomes = 0.',
      latex: valid
        ? `N(E) = ${hkdseC(a, k)} \\times ${hkdseC(b, other)} = ${formatBigIntLatex(waysA)} \\times ${formatBigIntLatex(waysB)} = ${formatBigIntLatex(favourable)}`
        : `N(E) = 0`,
      accent: 'amber',
    },
    {
      title: lang === 'zh' ? '除以等可能樣本空間' : 'Divide by Equally Likely Sample Space',
      note: lang === 'zh' ? '分子分母均採用無序組合，確保樣本空間一致。' : 'Both numerator and denominator use unordered combinations consistently.',
      latex: `P(E) = \\frac{N(E)}{N(\\Omega)} = \\frac{${formatBigIntLatex(favourable)}}{${hkdseC(n, r)}} = \\frac{${formatBigIntLatex(favourable)}}{${formatBigIntLatex(total)}} = ${rationalToLatex(prob)}`,
      accent: 'teal',
    },
  ];

  return {
    favourable,
    total,
    prob,
    latex: `P(E) = ${rationalToLatex(prob)}`,
    decimal: rationalToSmartDecimal(prob, 6),
    percent: rationalToPercent(prob, 2),
    steps,
  };
}

// ── Unified Scenario Wizard Engine (Pure BigInt) ───────────
export type ScenarioAction = 'line' | 'select' | 'selectArrange' | 'circle';
export type LineConstraint = 'adjacent' | 'non_adjacent' | 'fixed_ends' | 'fixed_head' | 'fixed_tail';
export type SelectConstraint = 'none' | 'at_least' | 'exactly' | 'at_most';

export interface ScenarioInput {
  countA: number;
  countB: number;
  action: ScenarioAction;
  selectCount: number;
  lineConstraints: LineConstraint[];
  selectConstraint: SelectConstraint;
  constraintK: number;
  nameAZh: string;
  nameAEn: string;
  nameBZh: string;
  nameBEn: string;
}

export interface ScenarioCaseRow {
  aChosen: number;
  bChosen: number;
  ways: bigint;
  latex: string;
}

export interface ScenarioSolution {
  valid: boolean;
  error?: string;
  count: bigint;
  sampleSpace: bigint;
  probability: BigRational;
  methodBadge: string;
  formulaLatex: string;
  steps: EvalStep[];
  complementTotal?: bigint;
  complementBad?: bigint;
  cases?: ScenarioCaseRow[];
  exampleOrder?: ('A' | 'B')[];
}

export function findValidLineExample(a: number, b: number, constraints: LineConstraint[]): ('A' | 'B')[] | null {
  const has = (c: LineConstraint) => constraints.includes(c);
  if (has('adjacent') && has('non_adjacent')) return null;
  if (has('fixed_ends') && a < 2) return null;
  if ((has('fixed_head') || has('fixed_tail')) && a < 1) return null;
  const total = a + b;
  const dead = new Set<string>();

  function dfs(remA: number, remB: number, lastA: boolean, phase: number): ('A' | 'B')[] | null {
    if (remA === 0 && remB === 0) {
      return (has('fixed_tail') || has('fixed_ends')) && !lastA ? null : [];
    }
    const key = `${remA},${remB},${lastA ? 1 : 0},${phase}`;
    if (dead.has(key)) return null;
    const isFirst = remA + remB === total;

    if (remA > 0 && !(has('non_adjacent') && lastA) && !(has('adjacent') && phase === 2)) {
      const rest = dfs(remA - 1, remB, true, 1);
      if (rest) return ['A', ...rest];
    }
    if (remB > 0 && !(isFirst && (has('fixed_head') || has('fixed_ends')))) {
      const rest = dfs(remA, remB - 1, false, phase === 1 ? 2 : phase);
      if (rest) return ['B', ...rest];
    }
    dead.add(key);
    return null;
  }

  return dfs(a, b, false, 0);
}

export function solveScenario(input: ScenarioInput, lang: Lang): ScenarioSolution {
  const a = Math.max(0, Math.min(20, Math.floor(input.countA)));
  const b = Math.max(0, Math.min(20, Math.floor(input.countB)));
  const n = a + b;
  const r = clampR(n, input.selectCount);
  const labelA = lang === 'zh' ? input.nameAZh : input.nameAEn;
  const labelB = lang === 'zh' ? input.nameBZh : input.nameBEn;

  const fail = (msg: string): ScenarioSolution => ({
    valid: false,
    error: msg,
    count: 0n,
    sampleSpace: 1n,
    probability: rat(0n, 1n),
    methodBadge: '',
    formulaLatex: '',
    steps: [],
  });

  if (n < 1) {
    return fail(lang === 'zh' ? '總人數／物件數必須至少為 1。' : 'Total items must be at least 1.');
  }

  // ── Circular Permutation ──
  if (input.action === 'circle') {
    const ans = circularBig(n);
    return {
      valid: true,
      count: ans,
      sampleSpace: ans,
      probability: rat(1n, 1n),
      methodBadge: lang === 'zh' ? '圓形排列（延伸）' : 'Circular Permutation (Extension)',
      formulaLatex: `(${n} - 1)! = ${formatBigIntLatex(ans)}`,
      steps: [
        {
          title: lang === 'zh' ? '固定 1 個物件作為參考點' : 'Anchor 1 Object to Remove Rotations',
          note: lang === 'zh' ? '圓桌沒有絕對首尾；旋轉整個圓桌算同一排法，因此先固定 1 個物件。' : 'A circular table has no fixed head/tail; anchoring 1 object eliminates all n rotational duplicates.',
          latex: `\\frac{${n}!}{${n}} = (${n} - 1)! = ${n - 1}!`,
          accent: 'teal',
        },
        {
          title: lang === 'zh' ? '排列其餘物件' : 'Arrange Remaining Objects',
          note: lang === 'zh' ? `其餘 ${n - 1} 個不同物件沿順時針任意排位（鏡像視為不同）。` : `Arrange the remaining ${n - 1} distinct objects clockwise (reflections remain distinct).`,
          latex: `${n - 1}! = ${formatBigIntLatex(ans)}`,
          accent: 'navy',
        },
      ],
    };
  }

  // ── Line Permutation ──
  if (input.action === 'line') {
    const sampleSpace = factorialBig(n);
    const cs = input.lineConstraints;
    const has = (c: LineConstraint) => cs.includes(c);

    if (has('adjacent') && has('non_adjacent')) {
      return fail(
        lang === 'zh'
          ? `條件衝突：${labelA}不能同時「必須相鄰」又「不能相鄰」，請取消其中一項。`
          : `Conflict: ${labelA} cannot be both adjacent and non-adjacent simultaneously.`,
      );
    }

    if (has('fixed_ends') && a < 2) {
      return fail(
        lang === 'zh'
          ? `兩端都必須是${labelA}，至少需要 2 個${labelA}（現只有 ${a} 個）。`
          : `Fixed ends require at least 2 ${labelA} items (only ${a} available).`,
      );
    }

    if ((has('fixed_head') || has('fixed_tail')) && a < 1) {
      return fail(
        lang === 'zh'
          ? `指定首／尾位需要至少 1 個${labelA}。`
          : `Fixed first/last position requires at least 1 ${labelA}.`,
      );
    }

    if (has('non_adjacent') && a > b + 1) {
      return fail(
        lang === 'zh'
          ? `${b} 個${labelB}只形成 ${b + 1} 個空位，無法把 ${a} 個${labelA}全部分開插入！`
          : `${b} ${labelB} items create only ${b + 1} gaps, not enough to separate ${a} ${labelA} items!`,
      );
    }

    const exampleOrder = findValidLineExample(a, b, cs) ?? undefined;

    if (cs.length > 1) {
      const memo = new Map<string, bigint>();
      const countPatterns = (remA: number, remB: number, lastA: boolean, phase: number): bigint => {
        if (remA === 0 && remB === 0) {
          return (has('fixed_tail') || has('fixed_ends')) && !lastA ? 0n : 1n;
        }
        const key = `${remA},${remB},${lastA ? 1 : 0},${phase}`;
        const hit = memo.get(key);
        if (hit !== undefined) return hit;
        const isFirst = remA + remB === n;
        let totalWays = 0n;
        if (remA > 0 && !(has('non_adjacent') && lastA) && !(has('adjacent') && phase === 2)) {
          totalWays += countPatterns(remA - 1, remB, true, 1);
        }
        if (remB > 0 && !(isFirst && (has('fixed_head') || has('fixed_ends')))) {
          totalWays += countPatterns(remA, remB - 1, false, phase === 1 ? 2 : phase);
        }
        memo.set(key, totalWays);
        return totalWays;
      };

      const patterns = countPatterns(a, b, false, 0);
      const idWays = factorialBig(a) * factorialBig(b);
      const ans = patterns * idWays;
      const prob = reduceRational(ans, sampleSpace);
      const layoutSub = lang === 'zh' ? '有效位置模式' : 'valid\\ layouts';
      return {
        valid: true,
        count: ans,
        sampleSpace,
        probability: prob,
        methodBadge: lang === 'zh' ? '多重條件精確計數' : 'Combined Constraints (Exact)',
        formulaLatex: `${formatBigIntLatex(patterns)} \\times ${a}! \\times ${b}! = ${formatBigIntLatex(ans)}`,
        exampleOrder,
        steps: [
          {
            title: lang === 'zh' ? '統計同時符合所有條件的類別排法' : 'Count Valid Category Layouts',
            note: lang === 'zh' ? '把多重條件一起考慮（不能分開各自相乘，否則會重疊計算）。' : 'Evaluate all active constraints simultaneously to avoid overlap errors.',
            latex: `N_{\\text{${layoutSub}}} = ${formatBigIntLatex(patterns)}`,
            accent: 'teal',
          },
          {
            title: lang === 'zh' ? '分配相異個體身份' : 'Assign Distinct Identities',
            note: lang === 'zh' ? `每個有效模式中，${a} 個${labelA}和 ${b} 個${labelB}各有 ${a}! × ${b}! 種排法。` : `Within each layout, permute the ${a} distinct ${labelA} and ${b} distinct ${labelB}.`,
            latex: `${a}! \\times ${b}! = ${formatBigIntLatex(factorialBig(a))} \\times ${formatBigIntLatex(factorialBig(b))} = ${formatBigIntLatex(idWays)}`,
            accent: 'amber',
          },
          {
            title: lang === 'zh' ? '乘法原理求總排法' : 'Multiply for Exact Total',
            note: lang === 'zh' ? '有效模式數 × 身份排法數。' : 'Valid category layouts × identity permutations.',
            latex: `N = ${formatBigIntLatex(patterns)} \\times ${formatBigIntLatex(idWays)} = ${formatBigIntLatex(ans)}`,
            accent: 'navy',
          },
        ],
      };
    }

    if (has('adjacent')) {
      if (a === 0) {
        const ans = factorialBig(b);
        return {
          valid: true,
          count: ans,
          sampleSpace,
          probability: rat(1n, 1n),
          methodBadge: lang === 'zh' ? '全排列（A 類為 0）' : 'Full Permutation (A = 0)',
          formulaLatex: `${b}! = ${formatBigIntLatex(ans)}`,
          exampleOrder,
          steps: [
            {
              title: lang === 'zh' ? '只排列 B 類物件' : 'Arrange B Items Only',
              note: lang === 'zh' ? 'A 類數目為 0，不會產生額外捆綁單元。' : 'With 0 A-items, no bundle unit is added.',
              latex: `${b}! = ${formatBigIntLatex(ans)}`,
              accent: 'teal',
            },
          ],
        };
      }
      const units = b + 1;
      const outer = factorialBig(units);
      const inner = factorialBig(a);
      const ans = outer * inner;
      const prob = reduceRational(ans, sampleSpace);
      const outerTxt = lang === 'zh' ? '外部單元排列' : 'Outer\\ units';
      const innerTxt = lang === 'zh' ? '捆綁內部排列' : 'Inner\\ bundle';
      return {
        valid: true,
        count: ans,
        sampleSpace,
        probability: prob,
        methodBadge: lang === 'zh' ? '捆綁法（必須相鄰）' : 'Bundling Method (Adjacent)',
        formulaLatex: `(${b}+1)! \\times ${a}! = ${formatBigIntLatex(ans)}`,
        exampleOrder,
        steps: [
          {
            title: lang === 'zh' ? `步驟 1：將 ${a} 個${labelA}捆成 1 個超級單元` : `Step 1: Bundle All ${a} ${labelA} into 1 Super-Unit`,
            note: lang === 'zh' ? `連同 ${b} 個${labelB}，共有 ${b} + 1 = ${units} 個單元排成一列。` : `Together with ${b} ${labelB}, arrange ${b} + 1 = ${units} units in a row.`,
            latex: `\\text{${outerTxt}} = (${b}+1)! = ${units}! = ${formatBigIntLatex(outer)}`,
            accent: 'teal',
          },
          {
            title: lang === 'zh' ? `步驟 2：捆綁內的 ${a} 個${labelA}各自排列` : `Step 2: Permute the ${a} ${labelA} Inside the Bundle`,
            note: lang === 'zh' ? '捆綁內的成員各自相異，交換次序會產生不同排法（切勿漏乘！）。' : 'Members inside the bundle are distinct, so multiply by their internal permutations.',
            latex: `\\text{${innerTxt}} = ${a}! = ${formatBigIntLatex(inner)}`,
            accent: 'amber',
          },
          {
            title: lang === 'zh' ? '步驟 3：乘法原理合併' : 'Step 3: Multiply Outer × Inner',
            note: lang === 'zh' ? '外部單元排法 × 捆綁內部排法。' : 'Outer unit arrangements × internal bundle arrangements.',
            latex: `N = ${units}! \\times ${a}! = ${formatBigIntLatex(outer)} \\times ${formatBigIntLatex(inner)} = ${formatBigIntLatex(ans)}`,
            accent: 'navy',
          },
        ],
      };
    }

    if (has('non_adjacent')) {
      const bPerm = factorialBig(b);
      const gaps = b + 1;
      const insertWays = nPrBig(gaps, a);
      const ans = bPerm * insertWays;
      const prob = reduceRational(ans, sampleSpace);
      const sepTxt = lang === 'zh' ? `先排\\ ${labelB}` : `Arrange\\ ${labelB}`;
      const gapTxt = lang === 'zh' ? `插入\\ ${gaps}\\ 個空位` : `Insert\\ into\\ ${gaps}\\ gaps`;
      return {
        valid: true,
        count: ans,
        sampleSpace,
        probability: prob,
        methodBadge: lang === 'zh' ? '插空法（不能相鄰）' : 'Insertion Method (Non-Adjacent)',
        formulaLatex: `${b}! \\times ${hkdseP(gaps, a)} = ${formatBigIntLatex(ans)}`,
        exampleOrder,
        steps: [
          {
            title: lang === 'zh' ? `步驟 1：先排 ${b} 個${labelB}作分隔` : `Step 1: Arrange ${b} ${labelB} as Separators`,
            note: lang === 'zh' ? `把沒有「不相鄰」限制的 ${b} 個${labelB}先排成一列。` : `First arrange the ${b} unrestricted ${labelB} items in a row.`,
            latex: `\\text{${sepTxt}} = ${b}! = ${formatBigIntLatex(bPerm)}`,
            accent: 'teal',
          },
          {
            title: lang === 'zh' ? `步驟 2：標出 ${gaps} 個空位並有序插入 ${a} 個${labelA}` : `Step 2: Pick ${a} of ${gaps} Gaps in Order`,
            note: lang === 'zh' ? `${b} 個${labelB}的兩端與中間共有 ${b} + 1 = ${gaps} 個空位；每個空位最多放 1 個${labelA}。` : `${b} separators form ${b} + 1 = ${gaps} gaps (including both ends); place at most one ${labelA} per gap.`,
            latex: `\\text{${gapTxt}} = ${hkdseP(gaps, a)} = \\frac{${gaps}!}{(${gaps}-${a})!} = ${formatBigIntLatex(insertWays)}`,
            accent: 'amber',
          },
          {
            title: lang === 'zh' ? '步驟 3：乘法原理求答案' : 'Step 3: Multiply Both Stages',
            note: lang === 'zh' ? '分隔排法 × 有序插空排法。' : 'Separator arrangements × ordered gap insertions.',
            latex: `N = ${b}! \\times ${hkdseP(gaps, a)} = ${formatBigIntLatex(bPerm)} \\times ${formatBigIntLatex(insertWays)} = ${formatBigIntLatex(ans)}`,
            accent: 'navy',
          },
        ],
      };
    }

    if (has('fixed_ends')) {
      const endsWays = nPrBig(a, 2);
      const midWays = factorialBig(n - 2);
      const ans = endsWays * midWays;
      const prob = reduceRational(ans, sampleSpace);
      const endsTxt = lang === 'zh' ? '優先填首尾兩端' : 'Fill\\ both\\ ends';
      const midTxt = lang === 'zh' ? '排列中間餘下位置' : 'Arrange\\ middle';
      return {
        valid: true,
        count: ans,
        sampleSpace,
        probability: prob,
        methodBadge: lang === 'zh' ? '特殊位置優先（兩端皆 A）' : 'Fixed Ends (A at Both Ends)',
        formulaLatex: `${hkdseP(a, 2)} \\times ${n - 2}! = ${formatBigIntLatex(ans)}`,
        exampleOrder,
        steps: [
          {
            title: lang === 'zh' ? `步驟 1：先從 ${a} 個${labelA}選 2 個放首尾` : `Step 1: Fill Both Ends from ${a} ${labelA}`,
            note: lang === 'zh' ? '首尾位置不同，次序重要，用排列。' : 'First and last positions are distinct, so order matters.',
            latex: `\\text{${endsTxt}} = ${hkdseP(a, 2)} = ${a} \\times ${a - 1} = ${formatBigIntLatex(endsWays)}`,
            accent: 'rose',
          },
          {
            title: lang === 'zh' ? `步驟 2：中間 ${n - 2} 個位置全排列` : `Step 2: Arrange Remaining ${n - 2} in the Middle`,
            note: lang === 'zh' ? `餘下所有未用的 ${n - 2} 人自由排在中間。` : `Permute the remaining ${n - 2} people freely in the middle slots.`,
            latex: `\\text{${midTxt}} = (${n}-2)! = ${n - 2}! = ${formatBigIntLatex(midWays)}`,
            accent: 'teal',
          },
          {
            title: lang === 'zh' ? '步驟 3：相乘得總排法' : 'Step 3: Multiply Both Stages',
            note: lang === 'zh' ? '特殊位置先決，再乘剩餘全排。' : 'Ends × middle arrangements.',
            latex: `N = ${hkdseP(a, 2)} \\times ${n - 2}! = ${formatBigIntLatex(endsWays)} \\times ${formatBigIntLatex(midWays)} = ${formatBigIntLatex(ans)}`,
            accent: 'navy',
          },
        ],
      };
    }

    if (has('fixed_head') || has('fixed_tail')) {
      const isHead = has('fixed_head');
      const remWays = factorialBig(n - 1);
      const ans = BigInt(a) * remWays;
      const prob = reduceRational(ans, sampleSpace);
      const slotTxt = isHead
        ? lang === 'zh' ? '首位選擇' : 'First\\ slot'
        : lang === 'zh' ? '尾位選擇' : 'Last\\ slot';
      return {
        valid: true,
        count: ans,
        sampleSpace,
        probability: prob,
        methodBadge: isHead
          ? lang === 'zh' ? '指定首位' : 'Fixed First Slot'
          : lang === 'zh' ? '指定尾位' : 'Fixed Last Slot',
        formulaLatex: `${a} \\times ${n - 1}! = ${formatBigIntLatex(ans)}`,
        exampleOrder,
        steps: [
          {
            title: lang === 'zh' ? `步驟 1：先填指定${isHead ? '首位' : '尾位'}` : `Step 1: Fill the Fixed ${isHead ? 'First' : 'Last'} Slot`,
            note: lang === 'zh' ? `從 ${a} 個${labelA}中任選 1 個。` : `Choose 1 of the ${a} ${labelA} items.`,
            latex: `\\text{${slotTxt}} = ${hkdseP(a, 1)} = ${a}`,
            accent: 'rose',
          },
          {
            title: lang === 'zh' ? `步驟 2：排列餘下 ${n - 1} 個位置` : `Step 2: Arrange Remaining ${n - 1} Slots`,
            note: lang === 'zh' ? `其餘 ${n - 1} 個物件無限制全排列。` : `Arrange all remaining ${n - 1} distinct items freely.`,
            latex: `(${n}-1)! = ${n - 1}! = ${formatBigIntLatex(remWays)}`,
            accent: 'teal',
          },
          {
            title: lang === 'zh' ? '步驟 3：乘法原理' : 'Step 3: Multiply',
            note: lang === 'zh' ? '特殊位選擇數 × 餘下全排。' : 'Pinned slot choices × remaining permutations.',
            latex: `N = ${a} \\times ${n - 1}! = ${formatBigIntLatex(ans)}`,
            accent: 'navy',
          },
        ],
      };
    }

    const ans = sampleSpace;
    return {
      valid: true,
      count: ans,
      sampleSpace,
      probability: rat(1n, 1n),
      methodBadge: lang === 'zh' ? '直線全排列（空位法）' : 'Full Line Permutation (Slot Method)',
      formulaLatex: `${hkdseP(n, n)} = ${n}! = ${formatBigIntLatex(ans)}`,
      exampleOrder,
      steps: [
        {
          title: lang === 'zh' ? `把全部 ${n} 個相異物件排入 ${n} 個位置` : `Fill ${n} Distinct Slots with ${n} Objects`,
          note: lang === 'zh' ? `第 1 位有 ${n} 個選擇，第 2 位剩 ${Math.max(1, n - 1)} 個，如此類推。` : `Slot 1 has ${n} choices, slot 2 has ${Math.max(1, n - 1)}, decreasing by 1 each time.`,
          latex: `${hkdseP(n, n)} = ${n}! = ${formatBigIntLatex(ans)}`,
          accent: 'teal',
        },
      ],
    };
  }

  // ── Selection (`select`) & Select-then-Arrange (`selectArrange`) ──
  const arrangeMult = input.action === 'selectArrange' ? factorialBig(r) : 1n;
  const totalComb = nCrBig(n, r);
  const sampleSpace = totalComb * arrangeMult;
  const isAssign = input.action === 'selectArrange';

  if (input.selectConstraint === 'none') {
    const ans = sampleSpace;
    const steps: EvalStep[] = [
      {
        title: lang === 'zh' ? `從 ${n} 個物件選出 ${r} 個` : `Choose ${r} from ${n} Distinct Items`,
        note: lang === 'zh' ? '先選出成員，不計選取次序。' : 'Select the unordered group of members first.',
        latex: `${hkdseC(n, r)} = ${formatBigIntLatex(totalComb)}`,
        accent: 'indigo',
      },
    ];
    if (isAssign) {
      steps.push({
        title: lang === 'zh' ? `再分配到 ${r} 個不同職位（× ${r}!）` : `Assign to ${r} Distinct Roles (× ${r}!)`,
        note: lang === 'zh' ? '先選後排等價於直接用排列。' : 'Select then arrange equals direct permutation.',
        latex: `N = ${hkdseC(n, r)} \\times ${r}! = ${hkdseP(n, r)} = ${formatBigIntLatex(ans)}`,
        accent: 'amber',
      });
    }
    return {
      valid: true,
      count: ans,
      sampleSpace,
      probability: rat(1n, 1n),
      methodBadge: isAssign
        ? lang === 'zh' ? '先選後排' : 'Select & Assign'
        : lang === 'zh' ? '基本組合' : 'Basic Combination',
      formulaLatex: isAssign
        ? `${hkdseC(n, r)} \\times ${r}! = ${formatBigIntLatex(ans)}`
        : `${hkdseC(n, r)} = ${formatBigIntLatex(ans)}`,
      steps,
    };
  }

  if (input.selectConstraint === 'exactly') {
    const k = Math.max(0, Math.min(r, Math.floor(input.constraintK)));
    const other = r - k;
    if (k > a || other < 0 || other > b) {
      return fail(
        lang === 'zh'
          ? `無法從 ${a} 個${labelA}選 ${k} 個並從 ${b} 個${labelB}選 ${other} 個。`
          : `Cannot select ${k} from ${a} ${labelA} and ${other} from ${b} ${labelB}.`,
      );
    }
    const wA = nCrBig(a, k);
    const wB = nCrBig(b, other);
    const teamWays = wA * wB;
    const ans = teamWays * arrangeMult;
    const prob = reduceRational(ans, sampleSpace);
    const steps: EvalStep[] = [
      {
        title: lang === 'zh' ? `從兩類分別選取成員` : 'Select Members from Each Group',
        note: lang === 'zh' ? `恰好 ${k} 個${labelA}配 ${other} 個${labelB}，用乘法原理相乘。` : `Pair ${k} ${labelA} with ${other} ${labelB} via the multiplication principle.`,
        latex: `${hkdseC(a, k)} \\times ${hkdseC(b, other)} = ${formatBigIntLatex(wA)} \\times ${formatBigIntLatex(wB)} = ${formatBigIntLatex(teamWays)}`,
        accent: 'indigo',
      },
    ];
    if (isAssign) {
      steps.push({
        title: lang === 'zh' ? `為每組 ${r} 人分配不同職位` : `Assign ${r} Distinct Roles per Team`,
        note: lang === 'zh' ? `每個合規小組都有 ${r}! 種職位分配方法。` : `Each valid team has ${r}! distinct role assignments.`,
        latex: `N = ${formatBigIntLatex(teamWays)} \\times ${r}! = ${formatBigIntLatex(teamWays)} \\times ${formatBigIntLatex(arrangeMult)} = ${formatBigIntLatex(ans)}`,
        accent: 'amber',
      });
    }
    return {
      valid: true,
      count: ans,
      sampleSpace,
      probability: prob,
      methodBadge: isAssign
        ? lang === 'zh' ? `恰好 ${k} 個（先選後排）` : `Exactly ${k} (Select & Assign)`
        : lang === 'zh' ? `恰好 ${k} 個（乘法原理）` : `Exactly ${k} (Direct Combination)`,
      formulaLatex: isAssign
        ? `${hkdseC(a, k)} \\times ${hkdseC(b, other)} \\times ${r}! = ${formatBigIntLatex(ans)}`
        : `${hkdseC(a, k)} \\times ${hkdseC(b, other)} = ${formatBigIntLatex(ans)}`,
      cases: [{ aChosen: k, bChosen: other, ways: teamWays, latex: `${hkdseC(a, k)} \\times ${hkdseC(b, other)}` }],
      steps,
    };
  }

  if (input.selectConstraint === 'at_least') {
    const minK = Math.max(1, Math.min(r, Math.floor(input.constraintK)));
    let badTeams = 0n;
    const badParts: string[] = [];
    for (let k = 0; k < minK; k++) {
      const other = r - k;
      if (k <= a && other >= 0 && other <= b) {
        const w = nCrBig(a, k) * nCrBig(b, other);
        badTeams += w;
        badParts.push(`${hkdseC(a, k)} \\times ${hkdseC(b, other)}`);
      }
    }
    const goodTeams = totalComb - badTeams;
    const ans = goodTeams * arrangeMult;
    const prob = reduceRational(ans, sampleSpace);
    const badTxt = lang === 'zh' ? '反面（不合條件）' : 'Complement\\ (bad)';
    const steps: EvalStep[] = [
      {
        title: lang === 'zh' ? '步驟 1：計算不限制的總選法' : 'Step 1: Total Unrestricted Selections',
        note: lang === 'zh' ? `先求從全部 ${n} 個中選 ${r} 個的總數。` : `Count all ways to choose ${r} from ${n}.`,
        latex: `${hkdseC(n, r)} = ${formatBigIntLatex(totalComb)}`,
        accent: 'navy',
      },
      {
        title: lang === 'zh' ? `步驟 2：計算反面（少於 ${minK} 個${labelA}）` : `Step 2: Count Complement (Fewer than ${minK} ${labelA})`,
        note: lang === 'zh' ? `扣除所有不符合條件的情況（${labelA}人數 = 0${minK > 1 ? `..${minK - 1}` : ''}）。` : `Count undesired outcomes with fewer than ${minK} ${labelA}.`,
        latex:
          badParts.length > 0
            ? `\\text{${badTxt}} = ${badParts.join(' + ')} = ${formatBigIntLatex(badTeams)}`
            : `\\text{${badTxt}} = 0`,
        accent: 'rose',
      },
      {
        title: lang === 'zh' ? '步驟 3：餘事法相減（總數 − 反面）' : 'Step 3: Subtract Total − Complement',
        note: lang === 'zh' ? '所有合規小組數 = 總數 − 反面。' : 'Valid teams = Total − Complement.',
        latex: isAssign
          ? `N = (${formatBigIntLatex(totalComb)} - ${formatBigIntLatex(badTeams)}) \\times ${r}! = ${formatBigIntLatex(goodTeams)} \\times ${formatBigIntLatex(arrangeMult)} = ${formatBigIntLatex(ans)}`
          : `N = ${formatBigIntLatex(totalComb)} - ${formatBigIntLatex(badTeams)} = ${formatBigIntLatex(ans)}`,
        accent: 'teal',
      },
    ];
    return {
      valid: true,
      count: ans,
      sampleSpace,
      probability: prob,
      methodBadge: lang === 'zh' ? `至少 ${minK} 個（餘事法）` : `At Least ${minK} (Complement)`,
      formulaLatex: isAssign
        ? `\\left(${hkdseC(n, r)} - ${badParts.length ? (badParts.length > 1 ? `(${badParts.join(' + ')})` : badParts[0]) : '0'}\\right) \\times ${r}! = ${formatBigIntLatex(ans)}`
        : `${hkdseC(n, r)} - ${badParts.length ? (badParts.length > 1 ? `(${badParts.join(' + ')})` : badParts[0]) : '0'} = ${formatBigIntLatex(ans)}`,
      complementTotal: totalComb * arrangeMult,
      complementBad: badTeams * arrangeMult,
      steps,
    };
  }

  // At Most k (Case Analysis / Disjoint Sum)
  const maxK = Math.max(0, Math.min(r, Math.floor(input.constraintK)));
  const cases: ScenarioCaseRow[] = [];
  let sumTeams = 0n;
  for (let k = 0; k <= Math.min(maxK, a); k++) {
    const other = r - k;
    if (other >= 0 && other <= b) {
      const ways = nCrBig(a, k) * nCrBig(b, other);
      sumTeams += ways;
      cases.push({
        aChosen: k,
        bChosen: other,
        ways,
        latex: `${hkdseC(a, k)} \\times ${hkdseC(b, other)}`,
      });
    }
  }
  const ans = sumTeams * arrangeMult;
  const prob = reduceRational(ans, sampleSpace);
  const steps: EvalStep[] = cases.map((c, idx) => ({
    title: lang === 'zh' ? `情況 ${idx + 1}：${c.aChosen} 個${labelA} + ${c.bChosen} 個${labelB}` : `Case ${idx + 1}: ${c.aChosen} ${labelA} + ${c.bChosen} ${labelB}`,
    note: lang === 'zh' ? '同一情況內兩類選法相乘。' : 'Multiply the two group choices within this case.',
    latex: `${c.latex} = ${formatBigIntLatex(c.ways)}`,
    accent: idx % 2 === 0 ? 'teal' : 'amber',
  }));
  steps.push({
    title: lang === 'zh' ? '加法原理：各互斥情況相加' : 'Addition Principle: Sum Disjoint Cases',
    note: isAssign
      ? lang === 'zh'
        ? `先把互斥情況相加得到小組數，再乘 ${r}! 分配職位。`
        : `Sum disjoint team cases first, then multiply by ${r}! for role assignment.`
      : lang === 'zh'
        ? '不同數量的情況互不重疊，直接相加。'
        : 'Cases with different counts are disjoint, so add them.',
    latex: isAssign
      ? `N = \\left(${cases.map(c => formatBigIntLatex(c.ways)).join(' + ') || '0'}\\right) \\times ${r}! = ${formatBigIntLatex(sumTeams)} \\times ${formatBigIntLatex(arrangeMult)} = ${formatBigIntLatex(ans)}`
      : `N = ${cases.map(c => formatBigIntLatex(c.ways)).join(' + ') || '0'} = ${formatBigIntLatex(ans)}`,
    accent: 'navy',
  });

  return {
    valid: true,
    count: ans,
    sampleSpace,
    probability: prob,
    methodBadge: lang === 'zh' ? `至多 ${maxK} 個（分類相加）` : `At Most ${maxK} (Disjoint Cases)`,
    formulaLatex:
      cases.length > 0
        ? isAssign
          ? `\\left(${cases.map(c => c.latex).join(' + ')}\\right) \\times ${r}! = ${formatBigIntLatex(ans)}`
          : `${cases.map(c => c.latex).join(' + ')} = ${formatBigIntLatex(ans)}`
        : '0',
    cases,
    steps,
  };
}
