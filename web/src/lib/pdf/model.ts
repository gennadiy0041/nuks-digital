import type { DomainCode } from "@nuks/engine";
import type { Locale } from "@/i18n/config";
import type { GentleStopReason, ReportPeriod } from "@/lib/dal/reports";
import type { ReportAudience } from "./params";

/**
 * Данные PDF-отчёта — уже проверенные, собранные и переведённые на язык документа (кроме подписей из pdf.json).
 * Документ (document.tsx) только раскладывает их по странице: без БД, дат «сейчас» и бизнес-логики.
 */

export interface PdfImage {
  data: Buffer;
  format: "jpg" | "png";
}

export interface PdfExercise {
  id: string;
  name: string;
  /** Упражнение из демо-каталога (не проверено авторами методики) — в документе с пометкой «демо». */
  demo: boolean;
}

export interface PdfHomeTask {
  id: string;
  name: string;
  demo: boolean;
  coachName: string;
  minutes: number;
  /** null — инвентарь не нужен. */
  equipment: string | null;
  instructions: string[];
  safety: string[];
  stopSignals: string[];
  /** Комментарий специалиста к заданию. */
  note: string | null;
  /** Отметок «сделали» за период отчёта. */
  doneInPeriod: number;
  image: PdfImage | null;
}

export interface PdfStop {
  exercise: string;
  reason: GentleStopReason;
  demo: boolean;
}

export interface PdfDomainLevel {
  code: DomainCode;
  name: string;
  color: string;
  /** Уровень 0–100 по последней точке динамики. */
  now: number;
  /** Уровень на начало периода; null — точка одна (сравнивать не с чем). */
  start: number | null;
}

export interface PdfLessonRow {
  /** ISO-время завершения занятия. */
  at: string;
  rated: number;
  stopped: number;
  /** Средняя оценка 0–3 по выполненным упражнениям (без остановленных); null — оценок нет. */
  avgQ: number | null;
}

export interface PdfSpecialistData {
  /** null — первичной оценки ещё нет. */
  levels: PdfDomainLevel[] | null;
  /** ISO-время последней точки динамики. */
  levelsAt: string | null;
  lessons: PdfLessonRow[];
  /** Сколько занятий за период всего (таблица показывает последние). */
  lessonsTotal: number;
}

export interface ReportPdfData {
  audience: ReportAudience;
  locale: Locale;
  /** ISO-время формирования отчёта (конец периода). */
  generatedAt: string;
  childName: string;
  centerName: string;
  specialist: { name: string; title: string | null } | null;
  period: ReportPeriod;
  from: string | null;
  to: string;
  /** Занятий ещё не было совсем. */
  neverStarted: boolean;
  lessonsCount: number;
  exercises: PdfExercise[];
  /** «Что получается лучше» — готовые фразы для родителя. */
  better: string[];
  /** «Над чем продолжаем (будем) работать» — готовые фразы для родителя. */
  working: string[];
  stops: PdfStop[];
  home: PdfHomeTask[];
  /** Пояснение про «демо» — один раз, в первом разделе, где названы демо-упражнения. */
  demoNoteIn: "did" | "pauses" | "home" | null;
  /** Зверушка-тренер ребёнка в шапке. */
  headerImage: PdfImage | null;
  /** Пометка демо-профиля (данные смоделированы) или null. */
  demoDataNote: string | null;
  /** Только для audience = "specialist". */
  specialistData: PdfSpecialistData | null;
}
