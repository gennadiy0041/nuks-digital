/**
 * Контракт AI-модуля NUKS Digital.
 *
 * Источник правды для логики — docs/NUKS_SPEC.md (§2–§8). Все функции движка — чистые и
 * детерминированные: никаких Date.now(), Math.random(), сети и БД. Время передаётся параметром `now`,
 * случайность — через сид (mulberry32).
 *
 * Тексты: каталог и справочники хранят русский текст в основных полях и переводы в `i18n`.
 * Объяснения возвращаются как коды причин с параметрами (`Reason`), а локализует их formatReason().
 */

export type Lang = "ru" | "kk" | "en";

/* ───────────────────────── Домены цифрового профиля (§2) ───────────────────────── */

export type DomainCode = "MOT" | "CRS" | "FIN" | "ATT" | "MEM" | "REG";

export interface DomainInfo {
  code: DomainCode;
  /** Полное название, ru. */
  name: string;
  /** Короткое название, ru. */
  short: string;
  /** Переводы. kk — «проверить носителем». */
  i18n?: Partial<Record<Exclude<Lang, "ru">, { name: string; short: string }>>;
}

/** Уровень домена 0–100. */
export type DomainLevels = Record<DomainCode, number>;

/* ───────────────────────── Первичная оценка (§3) ───────────────────────── */

/** 0 — не выполняет, 1 — с существенной помощью, 2 — с небольшой помощью, 3 — самостоятельно. */
export type Score03 = 0 | 1 | 2 | 3;

export interface ChecklistItem {
  id: string; // MOT1 … REG3
  domain: DomainCode;
  text: string;
  i18n?: Partial<Record<Exclude<Lang, "ru">, string>>;
  /** Всегда "demo", пока авторы методики не заменят чек-лист. */
  status: ContentStatus;
}

/** item id → балл 0–3. Сохранять оценку можно, только когда заполнены все 18 пунктов. */
export type AssessmentScores = Record<string, Score03>;

/* ───────────────────────── Цели семьи и ограничения (§4) ───────────────────────── */

export type GoalKey = "attention" | "school" | "coord" | "selfreg" | "hand";

export interface GoalInfo {
  key: GoalKey;
  name: string;
  domains: DomainCode[];
  i18n?: Partial<Record<Exclude<Lang, "ru">, string>>;
}

export type ConstraintKey = "vestibular" | "physical" | "fatigue" | "sound";

export interface ConstraintInfo {
  key: ConstraintKey;
  name: string;
  /** Источник сведений: «со слов законного представителя / по рекомендации врача» или «наблюдение специалиста». */
  source: string;
  i18n?: Partial<Record<Exclude<Lang, "ru">, { name: string; source: string }>>;
}

/* ───────────────────────── Каталог упражнений (§5) ───────────────────────── */

export type ContentStatus = "demo" | "approved";
export type Slot = "move" | "table" | "game" | "finish" | "manual";
export type Category = "neuro" | "cognitive" | "finish" | "craniosacral";
export type Intensity = "low" | "medium" | "high" | "none";
export type GameKind = "gonogo" | "sequence";
export type CoachKey = "bear" | "monkey" | "rabbit" | "fox" | "turtle" | "hedgehog" | "owl" | "firefly";

export interface ExerciseTexts {
  name: string;
  goal: string;
  equipment: string;
  instructions: string[];
  safety: string[];
  stopSignals: string[];
  expectedResult: string;
  criterion: string;
}

export interface Exercise extends ExerciseTexts {
  id: string; // NX-MOT-01 …
  category: Category;
  slot: Slot;
  game?: GameKind;
  /** Ручная техника (КС): система её не планирует и не выдаёт родителям. */
  manual?: boolean;
  /** Вклад в домены, веса. */
  weights: Partial<Record<DomainCode, number>>;
  /** Возрастной диапазон [от, до] в годах. */
  age: [number, number];
  /** Сложность 1–5 (0 у ручной техники). */
  difficulty: number;
  durationMin: number;
  intensity: Intensity;
  /** Есть вестибулярная нагрузка. */
  vestibular: boolean;
  /** Есть звуковой сигнал. */
  sound: boolean;
  status: ContentStatus;
  /** Можно ли давать домой. По умолчанию false — решают специалисты. */
  homeSafe: boolean;
  /** Зверушка-тренер (docs/CHARACTERS.md). */
  coach?: CoachKey;
  i18n?: Partial<Record<Exclude<Lang, "ru">, Partial<ExerciseTexts>>>;
}

/* ───────────────────────── Модель ребёнка (§6.1) ───────────────────────── */

export interface StopRecord {
  /** Сколько ещё занятий упражнение на паузе (после стопа = 2). */
  remaining: number;
  /** ISO-дата занятия, на котором был стоп. */
  date: string;
  reason: string;
}

export interface ChildModel {
  /** Латентный уровень по домену, логит-шкала. Уровень 0–100 = clamp(round(50 + 20·theta)). */
  theta: Record<DomainCode, number>;
  /** Индивидуальная поправка трудности упражнения для ребёнка. */
  delta: Record<string, number>;
  /** Паузы после стоп-сигнала. */
  stop: Record<string, StopRecord>;
  xp: number;
  badges: BadgeKey[];
  /** exerciseId → сколько раз выполнялось (для значков вроде «Спокойствие»). */
  counts: Record<string, number>;
}

/** Данные профиля ребёнка, нужные движку. Без диагнозов. */
export interface ChildProfile {
  birthYear: number;
  /** 1–12 */
  birthMonth: number;
  goals: GoalKey[];
  constraints: ConstraintKey[];
  /** Упражнения, исключённые специалистом вручную. */
  blocked: string[];
}

export interface EngineSettings {
  weights: { need: number; diff: number; var: number; eng: number };
  /** Целевая вероятность самостоятельного выполнения, 0.70. */
  target: number;
  /** Лимит занятия в минутах; при ограничении fatigue — не больше 20 (PLAN_RULES.fatigueLimitMin). */
  sessionMin: number;
  gamification: boolean;
  showScores: boolean;
}

/* ───────────────────────── История и результаты (§6.4) ───────────────────────── */

export interface GoNoGoMetrics {
  kind: "gonogo";
  trials: number;
  /** 0–1 */
  accuracy: number;
  hits: number;
  targets: number;
  falseAlarms: number;
  nonTargets: number;
  meanRtMs: number | null;
  stars: 1 | 2 | 3;
  /** Оценка 0–3, выведенная из точности по порогам (специалист может исправить). */
  q: Score03;
}

export interface SequenceMetrics {
  kind: "sequence";
  maxChain: number;
  attempts: number;
  stars: 1 | 2 | 3;
  q: Score03;
}

export type GameMetrics = GoNoGoMetrics | SequenceMetrics;

export interface ItemResult {
  exerciseId: string;
  /** null, если упражнение остановлено. */
  q: Score03 | null;
  /** Вовлечённость 1–5, null если не отмечена. */
  engagement: number | null;
  stopped: boolean;
  stopReason?: string;
  note?: string;
  game?: GameMetrics;
}

export interface SessionRecord {
  /** ISO-дата (YYYY-MM-DD или полная ISO-строка). */
  date: string;
  items: ItemResult[];
}

/** Завершённые занятия ребёнка в хронологическом порядке. */
export type History = SessionRecord[];

/* ───────────────────────── Объяснения ───────────────────────── */

/**
 * Код причины + параметры. Коды (минимальный набор, движок может добавлять свои):
 * исключения:  excl.manual, excl.age{min,max,age}, excl.ageUnknown{min,max} (возраст не вычисляется — исключено),
 *              excl.vestibular, excl.physical,
 *              excl.stop{date,reason,remaining?} (remaining нет, если остаток паузы неизвестен), excl.blocked
 * адаптации:   adapt.sound
 * объяснения:  why.domain{domain,level,priority?,avg?}, why.goal{goal}, why.difficulty{diff,p,zone: in|easier|harder},
 *              why.history{kind: repeat|again|mastered|maintain|new}, why.vestibularSafe, why.role{role}
 * сборка:      asm.timeTrim{exerciseId,limit}, asm.highIntensityLimit{exerciseId}
 * обновление:  upd.easier{exerciseId,result,p}, upd.harder{exerciseId,result,p}, upd.stopped{exerciseId,reason},
 *              upd.level{domain,before,after}
 */
export interface Reason {
  code: string;
  params?: Record<string, string | number | boolean>;
}

/* ───────────────────────── План занятия (§6.2) ───────────────────────── */

export type PlanRole = "warmup" | "main" | "game" | "finish";
export type VarietyKind = "repeat" | "again" | "mastered" | "maintain" | "new";

export interface Candidate {
  exerciseId: string;
  /** Прогноз самостоятельного выполнения 0–1. */
  P: number;
  needFit: number;
  diffFit: number;
  variety: number;
  varietyKind: VarietyKind;
  eng: number;
  score: number;
  mainDomain: DomainCode;
  adaptations: Reason[];
}

export interface Exclusion {
  exerciseId: string;
  reasons: Reason[];
}

export interface PlanItem {
  exerciseId: string;
  role: PlanRole;
  P: number;
  score: number;
  /** «Упражнение рекомендовано, потому что…» */
  reasons: Reason[];
  adaptations: Reason[];
}

export interface PlanStages {
  data: { assessments: number; sessions: number; results: number };
  safety: { excluded: number; total: number; excludedIds: string[] };
  needs: { priorities: DomainCode[]; levels: DomainLevels; avg: number };
  difficulty: { target: number };
  plan: { count: number; minutes: number; limit: number };
}

export interface Plan {
  items: PlanItem[];
  /** Полный рейтинг допущенных кандидатов, по убыванию score. */
  candidates: Candidate[];
  excluded: Exclusion[];
  priorities: DomainCode[];
  levels: DomainLevels;
  avg: number;
  totalMin: number;
  limitMin: number;
  stages: PlanStages;
  /** Заметки сборки (например, что убрано из-за лимита времени). */
  notes: Reason[];
}

export interface PlanInput {
  catalog: Exercise[];
  profile: ChildProfile;
  model: ChildModel;
  history: History;
  settings: EngineSettings;
  assessmentsCount: number;
  now: Date;
}

/* ───────────────────────── Итоги занятия (§6.4–6.5) ───────────────────────── */

export type BadgeKey = "first" | "streak3" | "steady" | "eagle" | "firefly" | "half" | "effort" | "calm";

export interface SessionOutcomeInput {
  model: ChildModel;
  /** Пункты плана с прогнозом P на момент планирования. */
  planned: { exerciseId: string; P: number }[];
  results: ItemResult[];
  catalog: Exercise[];
  /** ISO-дата занятия. */
  date: string;
  /** Предыдущие завершённые занятия (без текущего) — для серии и значков. */
  history: History;
}

export interface LevelChange {
  domain: DomainCode;
  before: number;
  after: number;
}

export interface XpBreakdown {
  exercises: number;
  session: number;
  streakBonus: number;
  total: number;
}

export interface SessionOutcome {
  model: ChildModel;
  /** «Как система адаптировала маршрут». */
  journal: Reason[];
  levelsBefore: DomainLevels;
  levelsAfter: DomainLevels;
  levelChanges: LevelChange[];
  xp: XpBreakdown;
  newBadges: BadgeKey[];
  levelBefore: number;
  levelAfter: number;
  streak: number;
}

export interface XpLevel {
  /** 0-based индекс уровня. */
  level: number;
  name: string;
  /** XP, с которого начинается текущий уровень. */
  floor: number;
  /** XP следующего уровня или null на последнем. */
  next: number | null;
  /** 0–1 прогресс до следующего уровня. */
  progress: number;
}

/* ───────────────────────── Демо (§8) ───────────────────────── */

export interface DemoChildSpec {
  id: "amir" | "alina" | "daniyal";
  name: string;
  /** "YYYY-MM" */
  birth: string;
  goals: GoalKey[];
  constraints: ConstraintKey[];
  note: string;
  scores: AssessmentScores;
  assessmentDaysAgo: number;
  sessionDaysAgo: number[];
  /** Рост «истинного» уровня (theta) за занятие. */
  growth: Record<DomainCode, number>;
  seed: number;
  /** Стоп основного двигательного упражнения на N-м занятии (1-based). */
  stopOnSession?: { session: number; reason: string };
}

export interface SimulatedSession {
  date: string;
  plan: Plan;
  results: ItemResult[];
  modelBefore: ChildModel;
  outcome: SessionOutcome;
}

export interface SimulatedChild {
  spec: DemoChildSpec;
  assessment: { date: string; scores: AssessmentScores; levels: DomainLevels };
  /** Модель после всех смоделированных занятий. */
  model: ChildModel;
  sessions: SimulatedSession[];
  /** План следующего занятия на дату `now`. */
  nextPlan: Plan;
}
