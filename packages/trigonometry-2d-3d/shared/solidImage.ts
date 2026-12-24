import { z } from "zod";

/** Condition extraction only. Metric coordinates are deliberately not in this schema.
 * Base and top arrays are cyclic and paired by index, never alphabetically sorted.
 * Evidence must describe explicit text/marks, not apparent pixel measurements.
 * Empty strings/arrays, null, and 'unknown' represent absent information; every
 * property is required so extraction cannot silently omit unsupported conditions.
 */
const text = z.string().max(2000);
const expression = z.string().max(120);
const label = z.string().regex(/^[A-Z]'?$/);
const confidence = z.number().finite().min(0).max(1);

export const solidImageAnalysisSchema = z
  .object({
    version: z.literal(1),
    solidKind: z.enum(["triangle", "prism", "pyramid", "unknown"]),
    baseShape: z.enum([
      "triangle",
      "rectangle",
      "square",
      "polygon",
      "unknown",
    ]),
    baseLabels: z.array(z.string().regex(/^[A-Z]$/)).max(6),
    topLabels: z.array(label).max(6),
    apexLabel: label.nullable(),
    rightPrism: z.boolean(),
    apexLocation: z.enum(["centroid", "vertex", "unknown"]),
    apexFootLabel: z
      .string()
      .regex(/^[A-Z]$/)
      .nullable(),
    height: expression.nullable(),
    parameterK: expression,
    layoutEvidence: text,
    layoutConfidence: confidence,
    lengths: z
      .array(
        z
          .object({
            a: label,
            b: label,
            value: expression,
            unit: z.string().max(40),
            evidence: text,
            confidence,
          })
          .strict()
      )
      .max(200),
    angles: z
      .array(
        z
          .object({
            a: label,
            vertex: label,
            b: label,
            value: expression,
            evidence: text,
            confidence,
          })
          .strict()
      )
      .max(200),
    relations: z
      .array(
        z
          .object({
            kind: z.enum(["perpendicular", "parallel"]),
            first: z.array(label).min(2).max(6),
            second: z.array(label).min(2).max(6),
            evidence: text,
            confidence,
          })
          .strict()
      )
      .max(200),
    dashedEdges: z.array(z.object({ a: label, b: label }).strict()).max(200),
    warnings: z.array(text).max(100),
  })
  .strict();

export type SolidImageAnalysis = z.infer<typeof solidImageAnalysisSchema>;
