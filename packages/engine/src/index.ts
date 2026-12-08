/**
 * Публичный API AI-модуля NUKS Digital. Веб-приложение импортирует только отсюда: `@nuks/engine`.
 * Все функции чистые и детерминированные (см. types.ts).
 */
export * from "./types";

// Контент (ДЕМО: требует проверки авторами методики)
export { DOMAINS, DOMAIN_CODES, domainName } from "./content/domains";
export { CHECKLIST, SCORE_LABELS, checklistText, scoreLabel } from "./content/checklist";
export { GOALS, CONSTRAINTS, goalName, constraintName } from "./content/goals";
export { CATALOG, BASE_STOP_SIGNALS, MANUAL_CARD_TEXT, getExercise, exerciseText, manualCardText } from "./content/catalog";
export { stopReasonText } from "./content/labels";

// Настройки
export { DEFAULT_SETTINGS } from "./settings";

// Модель ребёнка (§6.1) и оценка (§3)
export {
  sigmoid,
  clamp,
  levelFromTheta,
  thetaFromLevel,
  levelsFromModel,
  difficultyB,
  mainDomain,
  predictP,
  ageYears,
  isAssessmentComplete,
  levelsFromAssessment,
  initModel,
  mergeReassessment,
} from "./model";

// Рекомендации (§6.2–6.3)
export { safetyFilter } from "./safety";
export { rankCandidates, buildPlan, alternativesFor } from "./recommend";
export { formatReason } from "./explain";

// Итоги занятия и обновление модели (§6.4)
export { applySessionResults } from "./update";

// Геймификация (§6.5)
export { XP_RULES, LEVEL_NAMES, BADGES, levelForXp, streakLength, levelName, badgeText } from "./gamification";

// Мини-игры (§6.6)
export { GAME_THRESHOLDS, goNoGoSchedule, goNoGoMetrics, sequenceMetrics } from "./games";

// Демо (§8)
export { mulberry32 } from "./rng";
export { DEMO_SPECIALIST, DEMO_CHILDREN, simulateDemoChild } from "./demo";

// Дополнительно: справочные константы правил и вспомогательные функции (контракт выше не меняют)
export { isDomainCode } from "./content/domains";
export { constraintSource, goalDomains } from "./content/goals";
export {
  mapDomains,
  averageLevel,
  priorityDomains,
  weightOf,
  domainsByWeight,
  cloneModel,
} from "./model";
export { exclusionReasons, adaptationsFor, isManual, isPaused, outsideAgeRange } from "./safety";
export type { SafetyResult } from "./safety";
export {
  PLAN_RULES,
  VARIETY,
  ENGAGEMENT_DEFAULT,
  ROLE_ORDER,
  fitsRole,
  isHighIntensity,
  sessionLimitMin,
  difficultyZone,
  varietyFor,
  historyReason,
  engagementFor,
} from "./recommend";
export { REASON_CODES, formatDate, pluralRu } from "./explain";
export { UPDATE_RULES, STOP_REASONS } from "./update";
export {
  BADGE_RULES,
  xpThreshold,
  xpForItem,
  dayNumber,
  isAttempt,
  isCompletedSession,
  earnedBadges,
} from "./gamification";
export type { BadgeContext } from "./gamification";
export { GONOGO_DEFAULTS, GAME_SPECIALIST_NOTE, gameSpecialistNote } from "./games";
export type { GoNoGoTrial } from "./games";
export { DEMO_DATA_NOTE, demoDataNote, demoProfile, isoDate } from "./demo";
