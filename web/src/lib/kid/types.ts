import type { CoachKey } from "@nuks/engine";

/**
 * Контракт детского экрана (общий для сервера и клиента).
 * В состоянии — только то, что нужно ребёнку: имя (displayName), любимый тренер, упражнения из каталога и их статусы.
 * Никаких дат рождения, целей, ограничений, заметок, оценок специалиста.
 *
 * currentIndex — общий с экраном специалиста указатель текущей станции (контракт src/lib/dal/lessons.ts):
 * это LessonItem.position, текущая станция — первый НЕубранный пункт с position ≥ currentIndex.
 * Станции адресуются своей position.
 */

export type KidLang = "ru" | "kk" | "en";
export type KidSlot = "move" | "table" | "game" | "finish";
export type KidStationStatus = "pending" | "current" | "done";

export interface KidGoNoGoGame {
  kind: "gonogo";
  /** Детерминированное расписание показов (true — солнышко) из goNoGoSchedule(seed занятия). */
  schedule: boolean[];
  /** Пороги звёзд по точности [две, три] — для мгновенного показа, если сервер недоступен. */
  starsAt: [number, number];
}

export interface KidSequenceGame {
  kind: "sequence";
  /** Сид последовательностей «Светлячков» (из id занятия). */
  seed: number;
  /** Пороги звёзд по длине цепочки [две, три]. */
  starsAt: [number, number];
}

export type KidGame = KidGoNoGoGame | KidSequenceGame;

/** Петля-видео тренера (Blender, фаза 2). Пока файлов нет — показывается статичная фигурка. */
export interface KidMedia {
  mp4?: string;
  webm?: string;
  poster?: string;
}

export type KidRole = "warmup" | "main" | "game" | "finish";

export interface KidStation {
  position: number;
  exerciseId: string;
  /** Роль в плане занятия. */
  role: KidRole;
  slot: KidSlot;
  /**
   * Название из каталога (exerciseText). Инструкция каталога — протокол для специалиста, на экран ребёнка
   * она не передаётся: станция показывает и озвучивает детскую фразу из kid.json (kid.station.hint).
   */
  name: string;
  durationMin: number;
  coach: CoachKey;
  status: KidStationStatus;
  /** Ребёнок или специалист уже отметили станцию (звёздочка на карте). */
  done: boolean;
  game: KidGame | null;
  media: KidMedia | null;
}

export interface KidBadge {
  key: string;
  name: string;
}

/** Награды после завершения занятия специалистом (если геймификация включена). */
export interface KidReward {
  xpGained: number;
  xpTotal: number;
  /** 0-based */
  level: number;
  levelName: string;
  nextLevelName: string | null;
  /** 0–1 до следующего уровня */
  progress: number;
  badges: KidBadge[];
}

export interface KidState {
  lessonStatus: "planned" | "active" | "completed";
  childName: string;
  coach: CoachKey;
  /** Тихий режим: чувствительность к звукам — без звоночков. */
  quiet: boolean;
  gamification: boolean;
  lang: KidLang;
  currentIndex: number;
  /** position текущей станции; null — все станции пройдены. */
  current: number | null;
  /** Все станции отмечены или текущей нет. */
  allDone: boolean;
  stations: KidStation[];
  /** Звёзды = отмеченные станции. */
  stars: number;
  reward: KidReward | null;
}

export interface GoNoGoTrialInput {
  target: boolean;
  responded: boolean;
  rtMs: number | null;
}

export type KidEvent =
  | { type: "done"; position: number; exerciseId?: string }
  | { type: "go"; position: number; exerciseId?: string }
  | { type: "game"; position: number; exerciseId?: string; trials: GoNoGoTrialInput[] }
  | { type: "game"; position: number; exerciseId?: string; maxChain: number; attempts: number };

export type KidApiError = "invalid" | "not_found" | "closed" | "rate_limited" | "wrong_pin";
