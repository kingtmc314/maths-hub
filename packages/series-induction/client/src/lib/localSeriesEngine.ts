import {
  MathInputError,
  areTermsEquivalent,
  compileExpression,
  dependsOnN,
  samples,
  samplesReal,
  directSum,
  deterministicClosedForm,
  verifyClosedForm,
  expressionToLatex,
  decomposeRange,
  evalLatexExact,
  substituteVariableLatex,
  sumLatexValues,
  type RangeBlock,
  type SeriesSamples,
} from "../../../server/seriesMath";
import { buildInductionProof } from "../../../server/seriesProof";
import { substitutionStages } from "../../../server/seriesWorking";

function errorCode(error: unknown): string {
  if (!(error instanceof MathInputError)) return "computation_failed";
  if (error.code === "RESOURCE_LIMIT") return "resource_limit";
  if (error.code === "INVALID_INTERVAL" || error.code === "EMPTY_DOMAIN") return "invalid_range";
  if (["DOMAIN_ERROR", "NON_FINITE"].includes(error.code)) return "non_finite_term";
  if (error.code === "IRRATIONAL_RESULT") return "unsupported_exact_result";
  return "invalid_input";
}

function sumNotation(lower: string | number, upper: string | number, term: string): string {
  return `\\sum_{r=${typeof lower === "number" ? lower : expressionToLatex(lower)}}^{${typeof upper === "number" ? upper : expressionToLatex(upper)}} ${expressionToLatex(term)}`;
}

function sampleFields(s?: SeriesSamples) {
  return s ? { sampleValues: s.values, sampleExactLatex: s.exactLatex, verificationNs: s.ns } : {};
}

function invalidSeries(sumLatex: string, errorMsg: string, s?: SeriesSamples) {
  return {
    sumLatex,
    closedFormLatex: "",
    simplifiedLatex: "",
    seriesType: "unsupported",
    isValid: false,
    errorMsg,
    ...sampleFields(s),
  };
}

function invalidProof(errorMsg: string) {
  return {
    propositionLatex: "",
    baseCaseN: 1,
    baseCaseLHSLatex: "",
    baseCaseRHSLatex: "",
    baseCaseVerified: false,
    hypothesisLatex: "",
    inductiveStepGoalLatex: "",
    inductiveStepLHSLatex: "",
    inductiveStepRHSLatex: "",
    inductiveStepWorkingLines: [] as string[],
    conclusionLatex: "",
    errorMsg,
  };
}

function combineBlocks(blocks: readonly RangeBlock[], render: (b: RangeBlock) => string): string {
  return (
    blocks
      .map(
        (b, i) =>
          `${b.coefficient < 0 ? "-" : i ? "+" : ""}${Math.abs(b.coefficient) !== 1 ? `${Math.abs(b.coefficient)}\\cdot ` : ""}${render(b)}`
      )
      .join("") || "0"
  );
}

function aligned(lines: string[]): string {
  return `\\begin{aligned}${lines[0]}${lines
    .slice(1)
    .map(line => ` \\\\ &= ${line}`)
    .join("")}\\end{aligned}`;
}

export async function runLocalSeriesProcedure(path: string, input: any): Promise<any> {
  if (path === "auth.me") return null;
  if (path === "auth.logout") return { success: true };

  if (path === "series.compute") {
    const { lower, upper, term } = input;
    let sumLatex = "";
    let checkedSamples: SeriesSamples | undefined;
    try {
      compileExpression(lower, "bound");
      compileExpression(upper, "bound");
      compileExpression(term);
      sumLatex = sumNotation(lower, upper, term);
      const deterministic = deterministicClosedForm(term, lower, upper);
      if (deterministic) {
        try {
          checkedSamples = samples(term, lower, upper);
        } catch (err) {
          if (err instanceof MathInputError && err.code === "IRRATIONAL_RESULT" && deterministic.seriesType === "surd_telescoping") {
            checkedSamples = samplesReal(term, lower, upper, deterministic.simplifiedLatex);
          } else {
            throw err;
          }
        }
        return {
          sumLatex,
          ...deterministic,
          isValid: true,
          verification: "deterministic" as const,
          ...sampleFields(checkedSamples),
        };
      }
      checkedSamples = samples(term, lower, upper);
      if (dependsOnN(term)) return invalidSeries(sumLatex, "term_depends_on_n", checkedSamples);
      return invalidSeries(sumLatex, "formula_verification_failed", checkedSamples);
    } catch (error) {
      return invalidSeries(sumLatex, errorCode(error), checkedSamples);
    }
  }

  if (path === "series.induction") {
    try {
      if (!verifyClosedForm(input.closedForm, input.term, input.lower, input.upper)) {
        return invalidProof("formula_verification_failed");
      }
      const proof = buildInductionProof(input);
      return proof ?? invalidProof("proof_verification_failed");
    } catch (error) {
      return invalidProof(errorCode(error));
    }
  }

  if (path === "series.evaluate") {
    const { lower, upper, term, simplifiedLatex } = input;
    let sumLatex = "";
    const rejected = (errorMsg: string) => ({
      sumLatex,
      exactLatex: "",
      decimalValue: null,
      usedClosedForm: false,
      stepsLatex: [] as string[],
      method: "unsupported",
      supported: false,
      errorMsg,
    });
    try {
      compileExpression(term);
      sumLatex = sumNotation(lower, upper, term);
      if (dependsOnN(term)) return rejected("term_depends_on_n");
      const direct = directSum(term, lower, upper);
      if (!simplifiedLatex) {
        return {
          sumLatex,
          ...direct,
          decimalValue: direct.decimal,
          usedClosedForm: false,
          stepsLatex: [aligned([`${sumLatex} &= ${direct.exactLatex}`])],
          method: "direct_summation",
          supported: true,
        };
      }
      if (input.part1Term && !areTermsEquivalent(input.part1Term, term)) {
        return rejected("formula_mismatch");
      }
      const pLower = input.part1Lower ?? "1";
      const pUpper = input.part1Upper ?? "n";
      if (!verifyClosedForm(simplifiedLatex, term, pLower, pUpper)) {
        return rejected("formula_verification_failed");
      }
      const decomposition = decomposeRange(pLower, pUpper, lower, upper);
      if (decomposition.method === "unsupported") return rejected("unsupported_range");
      const { blocks, method } = decomposition;
      const values = blocks.map(block => {
        const value = evalLatexExact(simplifiedLatex, block.n);
        const check = directSum(term, block.lower, block.upper);
        if (sumLatexValues([value.exactLatex, check.exactLatex], [1, -1]).exactLatex !== "0") {
          throw new MathInputError("DOMAIN_ERROR", "Part 1 formula does not match the selected block");
        }
        return value;
      });
      const total = sumLatexValues(
        values.map(v => v.exactLatex),
        blocks.map(b => b.coefficient)
      );
      if (sumLatexValues([total.exactLatex, direct.exactLatex], [1, -1]).exactLatex !== "0") {
        return rejected("formula_verification_failed");
      }
      const symbol = /n/.test(pLower) && /n/.test(pUpper) ? "G" : "F";
      const substitution = combineBlocks(
        blocks,
        b => `\\left(${substituteVariableLatex(simplifiedLatex, "n", b.n)}\\right)`
      );
      const stages = blocks.map(b => substitutionStages(simplifiedLatex, b.n));
      const workingRows = [
        `${sumLatex} &= ${combineBlocks(blocks, b => `${symbol}(${b.n})`)}`,
        substitution,
      ];
      for (let stage = 0; stage < Math.max(0, ...stages.map(s => s.length)); stage++) {
        let i = 0;
        workingRows.push(
          combineBlocks(blocks, () => {
            const row = stages[i++];
            return `\\left(${row[Math.min(stage, row.length - 1)]}\\right)`;
          })
        );
      }
      if (blocks.length > 1) {
        let i = 0;
        workingRows.push(combineBlocks(blocks, () => `\\left(${values[i++].exactLatex}\\right)`));
      }
      workingRows.push(total.exactLatex);
      const working = aligned(workingRows);
      return {
        sumLatex,
        exactLatex: total.exactLatex,
        decimalValue: total.decimal,
        usedClosedForm: true,
        method,
        supported: true,
        decomposition: blocks,
        stepsLatex: [`${symbol}(n)=${sumNotation(pLower, pUpper, term)}=${simplifiedLatex}`, working],
      };
    } catch (error) {
      return rejected(errorCode(error));
    }
  }

  return null;
}
