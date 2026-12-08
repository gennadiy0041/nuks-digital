import type { EngineSettings } from "./types";

/** §7 */
export const DEFAULT_SETTINGS: EngineSettings = {
  weights: { need: 0.45, diff: 0.35, var: 0.1, eng: 0.1 },
  target: 0.7,
  sessionMin: 25,
  gamification: true,
  showScores: true,
};
