import { parse, simplify, fraction, type MathNode } from "mathjs";

function intGcd(a: number, b: number): number {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) {
    const t = b;
    b = a % b;
    a = t;
  }
  return a || 1;
}

function isPureNumericExpr(node: any): boolean {
  let ok = true;
  node.traverse((c: any) => {
    if (c.type === "FunctionNode" || c.type === "SymbolNode") ok = false;
  });
  return ok;
}

function exactIntRoot(n: number, q: number): number | null {
  if (q === 1) return n;
  if (n === 0) return 0;
  if (n < 0) {
    if (q % 2 === 0) return null;
    const r = exactIntRoot(-n, q);
    return r === null ? null : -r;
  }
  const r = Math.round(Math.pow(n, 1 / q));
  return Math.pow(r, q) === n ? r : null;
}

function simplifySqrtInt(n: number): string {
  if (n === 0) return "0";
  if (n === 1) return "1";
  let factor = 1;
  let rem = n;
  for (let k = 2; k * k <= rem; k++) {
    while (rem % (k * k) === 0) {
      factor *= k;
      rem /= k * k;
    }
  }
  if (rem === 1) return String(factor);
  return factor === 1 ? `sqrt(${rem})` : `${factor}*sqrt(${rem})`;
}

// Protect transcendental constants from mathjs's numerical constant evaluation.
// Numeric evaluation is used only to identify standard exact angles/roots, never as a raw decimal answer.
export function exactSimplify(expression: string): string {
  try {
    const constants = new Map<string, string>();
    let serial = 0;
    const protect = (value: string): MathNode => {
      const existing = Array.from(constants).find(([, v]) => v === value);
      if (existing) return parse(existing[0]);
      const key = `exactconstant${serial++}`;
      constants.set(key, value);
      return parse(key);
    };
    const isKnownConstSym = (name: string) =>
      [
        "pi",
        "e",
        "sqrt",
        "cbrt",
        "sin",
        "cos",
        "tan",
        "asin",
        "acos",
        "atan",
        "sinh",
        "cosh",
        "tanh",
        "log",
        "exp",
        "abs",
        "sec",
        "csc",
        "cot",
      ].includes(name);

    const isConstantExpr = (n: any): boolean => {
      let ok = true;
      n.traverse((c: any) => {
        if (c.type === "SymbolNode" && !isKnownConstSym(c.name)) ok = false;
      });
      return ok;
    };

    const restoreText = (text: string) => {
      for (const [key, value] of Array.from(constants).reverse()) {
        text = text.replace(new RegExp(`\\b${key}\\b`, "g"), `(${value})`);
      }
      return text;
    };

    const evalSafe = (node: MathNode): number => {
      try {
        const v = Number(node.compile().evaluate());
        return Number.isFinite(v) ? v : NaN;
      } catch {
        return NaN;
      }
    };

    const visit = (node: any): MathNode => {
      if (node.type === "ParenthesisNode") return visit(node.content);
      if (node.args) node = node.clone().map((child: MathNode) => visit(child));

      if (node.type === "FunctionNode") {
        const name = node.fn?.name;
        node = node.clone();
        node.args = node.args.map((arg: MathNode) => simplify(arg));
        const text = restoreText(node.toString());
        const rawArgs = node.args.map((a: any) => parse(restoreText(a.toString())));

        // Symbolic even/odd trig parity even when argument contains variables:
        // cos(-u) = cos(u), sec(-u) = sec(u), sin(-u) = -sin(u), tan(-u) = -tan(u)
        if (rawArgs.length === 1 && ["sin", "cos", "tan", "sec", "csc", "cot", "sinh", "cosh", "tanh"].includes(name)) {
          let inner: any = rawArgs[0];
          while (inner.type === "ParenthesisNode") inner = inner.content;
          if (inner.type === "OperatorNode" && inner.op === "-" && inner.args.length === 1) {
            const posArg = inner.args[0].toString();
            if (name === "cos" || name === "sec" || name === "cosh") {
              return visit(parse(`${name}(${posArg})`));
            }
            return visit(parse(`-(${name}(${posArg}))`));
          }
        }

        // Strip abs(...) for manifestly positive symbolic expressions like x^2 + 1, exp(x) + 1, 1 + cos(x)^2
        if (name === "abs" && rawArgs.length === 1 && !isConstantExpr(rawArgs[0])) {
          const innerStr = rawArgs[0].toString();
          if (
            /^\s*\(?[a-z]\s*\^\s*2\s*\+\s*\d+\)?\s*$/i.test(innerStr) ||
            /^\s*\(?exp\([^()]+\)\s*\+\s*\d+\)?\s*$/i.test(innerStr) ||
            /^\s*\(?\d+\s*\+\s*exp\([^()]+\)\)?\s*$/i.test(innerStr) ||
            /^\s*\(?\d+\s*\+\s*[a-z]\s*\^\s*2\)?\s*$/i.test(innerStr)
          ) {
            return node.args[0];
          }
        }

        if (!rawArgs.every(isConstantExpr)) return node;
        const arg = rawArgs[0];
        const n = evalSafe(arg);

        if (name === "sqrt") {
          if (Number.isInteger(n) && n >= 0) {
            const s = simplifySqrtInt(n);
            return /^\d+$/.test(s) ? parse(s) : protect(s);
          }
          if (isPureNumericExpr(arg) && Number.isFinite(n) && n >= 0) {
            const f = fraction(n);
            const num = Number(f.n);
            const den = Number(f.d);
            const rn = exactIntRoot(num, 2);
            const rd = exactIntRoot(den, 2);
            if (rn !== null && rd !== null) {
              return parse(simplify(`${rn}/${rd}`).toString());
            }
            if (num < 1e6 && den < 1e6) {
              const prod = simplifySqrtInt(num * den);
              return protect(`(${prod})/${den}`);
            }
          }
          return protect(text);
        }

        if (name === "cbrt") {
          if (Number.isInteger(n)) {
            const r = exactIntRoot(n, 3);
            if (r !== null) return parse(String(r));
          }
          return protect(text);
        }

        if (name === "abs") {
          if (!Number.isFinite(n)) return protect(text);
          const clean = arg.toString();
          if (Math.abs(n) < 1e-12) return parse("0");
          const isPositiveSumOfRads =
            n > 0 &&
            !/\b(sin|cos|tan|sec|csc|cot|asin|acos|atan|log)\b/.test(clean) &&
            !clean.includes("-");
          if (isPureNumericExpr(arg) || clean === "e" || clean === "pi" || isPositiveSumOfRads) {
            return n >= 0 ? visit(arg) : visit(parse(`-(${clean})`));
          }
          return protect(text);
        }

        if (["sin", "cos", "tan", "sec", "csc", "cot"].includes(name)) {
          if (Number.isFinite(n)) {
            const angle = n / Math.PI;
            const twelfths = Math.round(angle * 12);
            if (Math.abs(angle * 12 - twelfths) < 1e-10) {
              const k = ((twelfths % 24) + 24) % 24;
              const sine: Record<number, string> = {
                0: "0",
                2: "1/2",
                3: "sqrt(2)/2",
                4: "sqrt(3)/2",
                6: "1",
                8: "sqrt(3)/2",
                9: "sqrt(2)/2",
                10: "1/2",
                12: "0",
                14: "-1/2",
                15: "-sqrt(2)/2",
                16: "-sqrt(3)/2",
                18: "-1",
                20: "-sqrt(3)/2",
                21: "-sqrt(2)/2",
                22: "-1/2",
              };
              const sinV = sine[k];
              const cosV = sine[(k + 6) % 24];
              let value: string | undefined;
              if (name === "sin") value = sinV;
              else if (name === "cos") value = cosV;
              else if (name === "tan" && sinV && cosV && cosV !== "0") value = `(${sinV})/(${cosV})`;
              else if (name === "cot" && sinV && cosV && sinV !== "0") value = `(${cosV})/(${sinV})`;
              else if (name === "sec" && cosV && cosV !== "0") value = `1/(${cosV})`;
              else if (name === "csc" && sinV && sinV !== "0") value = `1/(${sinV})`;
              if (value) return visit(parse(value));
            }
          }
          return protect(text);
        }

        if (["asin", "acos", "atan"].includes(name)) {
          const angles =
            name === "atan"
              ? [-1 / 3, -1 / 4, -1 / 6, 0, 1 / 6, 1 / 4, 1 / 3]
              : name === "asin"
                ? [-1 / 2, -1 / 3, -1 / 4, -1 / 6, 0, 1 / 6, 1 / 4, 1 / 3, 1 / 2]
                : [0, 1 / 6, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 5 / 6, 1];
          for (const a of angles) {
            const fn = name === "atan" ? Math.tan : name === "asin" ? Math.sin : Math.cos;
            if (Math.abs(n - fn(a * Math.PI)) < 1e-12) {
              return a === 0 ? parse("0") : protect(simplify(`${a}*pi`).toString());
            }
          }
          return protect(text);
        }

        if (["sinh", "cosh", "tanh"].includes(name)) {
          if (Math.abs(n) < 1e-12) return parse(name === "cosh" ? "1" : "0");
          return protect(text);
        }

        if (name === "log") {
          if (Math.abs(n - 1) < 1e-12) return parse("0");
          if (arg.toString() === "e" && rawArgs.length === 1) return parse("1");
          if (rawArgs.length === 2 && arg.toString() === rawArgs[1].toString()) return parse("1");

          if (rawArgs.length === 1) {
            // ln(e^k) -> k
            let inner: any = arg;
            while (inner.type === "ParenthesisNode") inner = inner.content;
            if (inner.type === "FunctionNode" && inner.fn?.name === "exp") {
              return visit(inner.args[0]);
            }
            if (inner.type === "OperatorNode" && inner.op === "^" && inner.args[0].toString() === "e") {
              return visit(inner.args[1]);
            }
            // ln(sqrt(m)) -> (1/2)*ln(m)
            if (inner.type === "FunctionNode" && inner.fn?.name === "sqrt") {
              return visit(parse(`(1/2)*log(${inner.args[0].toString()})`));
            }
            // ln(p/q) -> ln(p) - ln(q) and ln(p^k) -> k*ln(p) for small rationals
            if (isPureNumericExpr(arg) && Number.isFinite(n) && n > 0) {
              try {
                const f = fraction(n);
                const num = Number(f.n);
                const den = Number(f.d);
                if (num < 1000 && den < 1000) {
                  const powReduce = (k: number): string => {
                    if (k === 1) return "0";
                    for (const base of [2, 3, 5, 6, 7, 10]) {
                      let p = 1;
                      let val = base;
                      while (val < k) {
                        val *= base;
                        p++;
                      }
                      if (val === k && p >= 2) return `${p}*log(${base})`;
                    }
                    return `log(${k})`;
                  };
                  if (den > 1) {
                    const numPart = powReduce(num);
                    const denPart = powReduce(den);
                    const combined =
                      numPart === "0" ? `-(${denPart})` : `(${numPart})-(${denPart})`;
                    return visit(parse(combined));
                  }
                  const red = powReduce(num);
                  if (red !== `log(${num})`) return visit(parse(red));
                }
              } catch {}
            }
          }
          return protect(text);
        }

        if (name === "exp") {
          if (Math.abs(n) < 1e-12) return parse("1");
          let inner: any = arg;
          while (inner.type === "ParenthesisNode") inner = inner.content;
          if (inner.type === "FunctionNode" && inner.fn?.name === "log" && inner.args.length === 1) {
            return visit(inner.args[0]);
          }
          return protect(`e^(${arg.toString()})`);
        }

        return protect(text);
      }

      if (node.type === "OperatorNode" && node.op === "^") {
        const [base, power] = node.args;
        const b = restoreText(base.toString());
        const p = restoreText(power.toString());
        const pb = parse(b);
        const pp = parse(p);
        let rootBase: any = pb;
        while (rootBase.type === "ParenthesisNode") rootBase = rootBase.content;
        const exponent = isConstantExpr(pp) ? evalSafe(pp) : NaN;

        if (
          rootBase.type === "FunctionNode" &&
          rootBase.fn?.name === "sqrt" &&
          Number.isInteger(exponent / 2)
        ) {
          return visit(parse(`(${rootBase.args[0].toString()})^(${exponent / 2})`));
        }

        if (isConstantExpr(pb) && isConstantExpr(pp)) {
          const expVal = evalSafe(pp);
          const baseVal = evalSafe(pb);
          if (Number.isFinite(expVal) && Math.abs(expVal) < 1e-12) return parse("1");

          // Evaluate base FIRST before protecting fractional powers!
          // Handles 0^(3/2)=0, 1^(5/2)=1, 4^(3/2)=8, 4^(5/2)=32, 9^(3/2)=27, (-8)^(2/3)=4, (9/4)^(3/2)=27/8!
          if (Number.isFinite(baseVal)) {
            if (Math.abs(baseVal) < 1e-12 && expVal > 0) return parse("0");
            if (Math.abs(baseVal - 1) < 1e-12) return parse("1");

            if (isPureNumericExpr(pb) && isPureNumericExpr(pp)) {
              try {
                const bf = fraction(baseVal);
                const pf = fraction(expVal);
                const bSign = Number(bf.s);
                const bn = Number(bf.n);
                const bd = Number(bf.d);
                const pSign = Number(pf.s);
                const pn = Number(pf.n);
                const pd = Number(pf.d);

                if (bn < 1e5 && bd < 1e5 && pn <= 12 && pd <= 6) {
                  const rn = exactIntRoot(bSign * bn, pd);
                  const rd = exactIntRoot(bd, pd);
                  if (rn !== null && rd !== null) {
                    const top = Math.pow(rn, pn);
                    const bot = Math.pow(rd, pn);
                    const exprStr = pSign >= 0 ? `(${top})/(${bot})` : `(${bot})/(${top})`;
                    return parse(simplify(exprStr).toString());
                  }
                  // Handle (n)^(k/2) = n^floor(k/2) * sqrt(n) for positive integer n
                  if (pd === 2 && bd === 1 && bSign > 0 && pSign > 0 && pn >= 3) {
                    const whole = Math.floor(pn / 2);
                    const intPart = Math.pow(bn, whole);
                    const radPart = simplifySqrtInt(bn);
                    return protect(simplify(`(${intPart})*(${radPart})`).toString());
                  }
                }
              } catch {}
            }
          }

          if (b === "e" || b.includes("pi") || !Number.isInteger(expVal)) {
            return protect(`(${b})^(${p})`);
          }
        }
      }
      return node;
    };

    let result = simplify(visit(parse(expression))).toString();
    for (const [key, value] of Array.from(constants).reverse()) {
      result = result.replace(new RegExp(`\\b${key}\\b`, "g"), `(${value})`);
    }
    return parse(result).toString();
  } catch {
    return expression;
  }
}
