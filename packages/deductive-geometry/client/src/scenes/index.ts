import type { Scene } from "@/lib/scenes";
import { angleScenes } from "./angles";
import { parallelScenes } from "./parallel";
import { triangleScenes } from "./triangle";
import { congruentScenes } from "./congruent";
import { similarScenes } from "./similar";
import { centreScenes } from "./centres";
import { parallelogramScenes } from "./parallelogram";
import { quadrilateralScenes } from "./quadrilaterals";
import { polygonScenes } from "./polygon";

export const SCENES: Record<string, Scene[]> = {
  angles: angleScenes,
  parallel: parallelScenes,
  triangle: triangleScenes,
  congruent: congruentScenes,
  similar: similarScenes,
  centres: centreScenes,
  parallelogram: parallelogramScenes,
  quadrilaterals: quadrilateralScenes,
  polygon: polygonScenes,
};

export const TOTAL_SCENES = Object.values(SCENES).reduce((n, s) => n + s.length, 0);
export const TOTAL_STEPS = Object.values(SCENES).reduce(
  (n, scenes) => n + scenes.reduce((m, s) => m + s.steps.length, 0),
  0,
);
