import type { CoachKey, GameKind, GameMetrics, PlanRole } from "@nuks/engine";

/** Изменяемая часть пункта занятия (её же отдаёт опрос /api/lessons/[id]/state). */
export interface RunnerItemState {
  q: number | null;
  engagement: number | null;
  note: string | null;
  stopped: boolean;
  stopReason: string | null;
  gameMetrics: GameMetrics | null;
  /** ISO-время, когда ребёнок нажал «Готово» на своём экране. */
  kidDoneAt: string | null;
}

/** Станция занятия на экране специалиста: тексты каталога подготовлены на сервере. */
export interface RunnerItem extends RunnerItemState {
  id: string;
  position: number;
  exerciseId: string;
  name: string;
  role: PlanRole;
  coach: CoachKey;
  durationMin: number;
  difficulty: number;
  goal: string;
  equipment: string;
  instructions: string[];
  safety: string[];
  stopSignals: string[];
  expectedResult: string;
  criterion: string;
  adaptations: string[];
  /** Прогноз P на момент планирования, 0–1. */
  predicted: number;
  game: GameKind | null;
  source: "ai" | "specialist";
}

export type LessonStatus = "planned" | "active" | "completed" | "cancelled";

export interface RunnerLesson {
  id: string;
  childId: string;
  childName: string;
  status: LessonStatus;
  plannedFor: string;
  startedAt: string | null;
  completedAt: string | null;
  /** position текущей станции (контракт с детским экраном). */
  currentIndex: number;
  kidPairedAt: string | null;
}

/** Ответ GET /api/lessons/[id]/state. */
export interface LessonStateDto {
  status: LessonStatus;
  currentIndex: number;
  kidPairedAt: string | null;
  items: ({ id: string } & RunnerItemState)[];
}

/** Справочники движка, нужные экрану (передаются с сервера, чтобы не тянуть движок в клиент). */
export interface RunnerRefs {
  scoreLabels: [string, string, string, string];
  stopReasons: string[];
  gameNote: string;
  thresholds: {
    gonogo: [number, number, number];
    sequence: [number, number, number];
  };
}
