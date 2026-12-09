import type { CoachKey, GameKind, GameMetrics, PlanRole } from "@nuks/engine";
import type { StopReasonLabels, StopReasonOption } from "./stop-reason";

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

/** draft — черновик AI-плана (время занятия не назначено), planned — назначенное занятие. */
export type LessonStatus = "draft" | "planned" | "active" | "completed" | "cancelled";

export interface RunnerLesson {
  id: string;
  childId: string;
  childName: string;
  status: LessonStatus;
  /**
   * Обработка данных ребёнка: active — можно записывать; stopped — согласие отозвано; archived — профиль в архиве.
   * Не active → экран только для просмотра (запись всё равно отклонит сервер), доступна лишь отмена занятия.
   */
  childStatus: "active" | "stopped" | "archived";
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
  /** Статус обработки данных ребёнка (child.status): не active — согласие отозвано или профиль в архиве. */
  childStatus: string;
  currentIndex: number;
  kidPairedAt: string | null;
  items: ({ id: string } & RunnerItemState)[];
}

/** Справочники движка, нужные экрану (передаются с сервера, чтобы не тянуть движок в клиент). */
export interface RunnerRefs {
  scoreLabels: [string, string, string, string];
  /** Причины в окне «Стоп»: value — русский канонический текст (его пишем в БД), label — на языке интерфейса. */
  stopReasons: StopReasonOption[];
  /** Переводы записанных причин остановки (displayStopReason): stopReason в состоянии пункта — русский текст из БД. */
  stopReasonLabels: StopReasonLabels;
  /** Подпись под мини-игрой для специалиста (gameSpecialistNote) на языке интерфейса. */
  gameNote: string;
  thresholds: {
    gonogo: [number, number, number];
    sequence: [number, number, number];
  };
}

/**
 * Итог сохранения заметки: true — на сервере, "queued" — связи нет, заметка сохранена на устройстве и уйдёт
 * из очереди (lib/offline/lesson-outbox.ts), false — сервер отказал.
 */
export type NoteSaveResult = boolean | "queued";
