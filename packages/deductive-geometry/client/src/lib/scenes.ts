import type { ComponentType } from "react";

/** Live numeric inputs a scene exposes under the figure. */
export type SceneParam = {
  id: string;
  /** Short label, e.g. "∠AOC" or "相似比 k". */
  label: string;
  /** Optional English label for EN toggle. */
  labelEn?: string;
  min: number;
  max: number;
  /** Slider step; defaults to 1. */
  step?: number;
  /** Initial value. */
  value: number;
  unit?: string;
  /** Hide from the numeric panel (driven by dragging instead). */
  hidden?: boolean;
};

export type SceneValues = Record<string, number>;

export type ScenePreset = {
  id: string;
  labelZh: string;
  labelEn: string;
  values: SceneValues;
  /** Optional step index to jump to when applying the preset. */
  step?: number;
};

/** A proof line may depend on the current parameter values. */
export type SceneText = string | ((values: SceneValues) => string);

export type SceneStep = {
  /** Short label shown in the proof column, e.g. "作輔助線". */
  title: string;
  /** Optional English step title. */
  titleEn?: string;
  /** The geometric statement for this step (supports inline $...$ KaTeX). */
  statement: SceneText;
  /** Optional English geometric statement. */
  statementEn?: SceneText;
  /** DSE reason abbreviation, e.g. "alt. ∠s, AB ∥ CD". */
  reason?: string;
  /** Optional extra explanation under the statement. */
  note?: SceneText;
  /** Optional English extra note. */
  noteEn?: SceneText;
  /** Marks a step that goes beyond the DSE compulsory syllabus. */
  extra?: boolean;
};

export type Scene = {
  id: string;
  title: string;
  zh: string;
  /** One-line description under the scene title. */
  caption?: string;
  captionEn?: string;
  /** Plain-language intuition tip displayed in the inspector. */
  intuitionZh?: string;
  intuitionEn?: string;
  /** Curated HKDSE presets for instant exploration. */
  presets?: ScenePreset[];
  /** SVG viewBox; defaults to 0 0 760 520. */
  viewBox?: string;
  steps: SceneStep[];
  /** Optional live inputs shown under the figure. */
  params?: SceneParam[];
  Figure: ComponentType<{
    values?: SceneValues;
    onChange?: (patch: SceneValues) => void;
  }>;
};

/** Resolve a scene text against the current parameter values. */
export function sceneText(text: SceneText | undefined, values: SceneValues): string {
  if (text === undefined) return "";
  return typeof text === "function" ? text(values) : text;
}

export const DEFAULT_VIEWBOX = "0 0 760 520";
