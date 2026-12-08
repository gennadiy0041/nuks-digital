import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  DEMO_DATA_NOTE,
  DOMAIN_CODES,
  domainName,
  exerciseText,
  getExercise,
  isManual,
  type CoachKey,
  type Lang,
} from "@nuks/engine";
import type { Locale } from "@/i18n/config";
import type { AuthContext } from "@/lib/auth/context";
import { coachForExercise, isCoachKey } from "@/lib/coaches";
import { buildParentReport, getDynamics, type ReportPeriod } from "@/lib/dal/reports";
import { prisma } from "@/lib/db";
import { DOMAIN_COLORS, DOMAIN_PARENT_TEXT } from "@/lib/domains";
import type { PdfHomeTask, PdfImage, PdfSpecialistData, ReportPdfData } from "./model";
import type { ReportAudience } from "./params";

/**
 * Данные PDF-отчёта. Доступ к ребёнку проверяется ДО вызова (lib/pdf/access.ts): здесь только чтение по уже
 * проверенному ребёнку (его id; настройки центра — явно по его organizationId).
 */

export interface PdfChild {
  id: string;
  displayName: string;
  specialistId: string | null;
  organizationId: string;
  coach: string;
  isDemo: boolean;
}

/** В таблице занятий специалиста — последние N за период (длинный период не раздувает документ). */
const MAX_LESSON_ROWS = 30;

const posterCache = new Map<CoachKey, Promise<PdfImage | null>>();

/**
 * Зверушка-тренер целиком: первый кадр петли «ожидание» (JPG 720×720 из рендеров Blender, ~40 КБ).
 * Путь задан статически (public/coaches/<тренер>/idle.jpg): так трассировка сборки берёт только эти 8 файлов, а не всю
 * папку public с видео. Кадры упражнений не берём: у упражнений для рук это крупный план ладоней — в миниатюре не читается.
 * Нет файла — документ без картинки.
 */
function coachPoster(coach: CoachKey): Promise<PdfImage | null> {
  let hit = posterCache.get(coach);
  if (!hit) {
    hit = readFile(path.join(process.cwd(), "public/coaches", coach, "idle.jpg"))
      .then((data): PdfImage => ({ data, format: "jpg" }))
      .catch(() => null);
    posterCache.set(coach, hit);
  }
  return hit;
}

/** «Не требуется» в каталоге — инвентарь не нужен: строку «Понадобится: …» не печатаем. */
function equipmentOf(value: string): string | null {
  const v = value.trim();
  if (v === "" || /^(не требуется|нет|—|-)\.?$/i.test(v)) return null;
  // «Стол» → «стол» в середине фразы; аббревиатуры («МЯЧ», «ПК») не трогаем.
  return v.length > 1 && v.charAt(1) === v.charAt(1).toLowerCase() ? v.charAt(0).toLowerCase() + v.slice(1) : v;
}

function isDemoExercise(ex: { status: string }): boolean {
  return ex.status !== "approved";
}

export async function loadReportPdfData(input: {
  audience: ReportAudience;
  child: PdfChild;
  centerName: string;
  period: ReportPeriod;
  locale: Locale;
  /** Контекст специалиста; для audience = "specialist" обязателен (динамика — через getDynamics с его доступом). */
  specialistCtx: AuthContext | null;
}): Promise<ReportPdfData> {
  const { audience, child, centerName, period, locale, specialistCtx } = input;
  if (audience === "specialist" && !specialistCtx) {
    throw new Error("PDF: версия для специалиста строится только в контексте специалиста");
  }
  const lang: Lang = locale;

  const report = await buildParentReport(child, centerName, period, lang);
  const from = report.from ? new Date(report.from) : null;

  const [tasks, homeSafe, dynamics, headerImage] = await Promise.all([
    prisma.homeTask.findMany({
      where: { childId: child.id, active: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        exerciseId: true,
        note: true,
        _count: { select: { logs: from ? { where: { doneAt: { gte: from } } } : true } },
      },
    }),
    // Решение центра «можно давать домой» проверяется и здесь: снятое разрешение убирает задание из документа.
    prisma.orgExerciseSetting.findMany({
      where: { organizationId: child.organizationId, homeSafe: true },
      select: { exerciseId: true },
    }),
    audience === "specialist" && specialistCtx ? getDynamics(specialistCtx, child.id) : Promise.resolve(null),
    coachPoster(isCoachKey(child.coach) ? child.coach : "bear"),
  ]);

  /* ── задания домой ── */
  const allowed = new Set(homeSafe.map((r) => r.exerciseId));
  const byExercise = new Map<string, PdfHomeTask & { coach: CoachKey }>();
  for (const task of tasks) {
    const ex = getExercise(task.exerciseId);
    if (!ex || isManual(ex) || !allowed.has(ex.id)) continue;
    const note = task.note?.trim() || null;
    const prev = byExercise.get(ex.id);
    if (prev) {
      prev.doneInPeriod += task._count.logs;
      prev.note ??= note;
      continue;
    }
    const text = exerciseText(ex, lang);
    const coach = coachForExercise(ex.id);
    byExercise.set(ex.id, {
      id: task.id,
      name: text.name,
      demo: isDemoExercise(ex),
      coach: coach.key,
      coachName: coach.name,
      minutes: ex.durationMin,
      // «не требуется» распознаётся по русскому тексту каталога, перевод — по тому же полю
      equipment: equipmentOf(ex.equipment) && equipmentOf(text.equipment),
      instructions: text.instructions,
      safety: text.safety,
      stopSignals: text.stopSignals,
      note,
      doneInPeriod: task._count.logs,
      image: null,
    });
  }
  const home: PdfHomeTask[] = await Promise.all(
    [...byExercise.values()].map(async ({ coach, ...task }) => ({ ...task, image: await coachPoster(coach) })),
  );

  /* ── текст для родителя (как на странице отчёта) ── */
  const neverStarted = report.totalLessons === 0;
  const exercises = report.exercises.map((ex) => {
    const full = getExercise(ex.id);
    return { id: ex.id, name: full ? exerciseText(full, lang).name : ex.name, demo: ex.demo };
  });
  const demoNoteIn: ReportPdfData["demoNoteIn"] =
    !neverStarted && exercises.some((e) => e.demo)
      ? "did"
      : report.stops.some((s) => s.demo)
        ? "pauses"
        : home.some((h) => h.demo)
          ? "home"
          : null;

  /* ── для специалиста: уровни доменов и занятия за период ── */
  let specialistData: PdfSpecialistData | null = null;
  if (dynamics) {
    const points = dynamics.dynamics.points;
    const last = points[points.length - 1] ?? null;
    const fromIso = report.from;
    let levels: PdfSpecialistData["levels"] = null;
    if (last) {
      // Начало периода — последняя точка до него, иначе первая точка (оценка внутри периода); как в buildParentReport.
      const before = fromIso ? points.filter((p) => p.at < fromIso) : [];
      const start = before[before.length - 1] ?? points[0]!;
      const hasStart = start.id !== last.id;
      levels = DOMAIN_CODES.map((code) => ({
        code,
        name: domainName(code, lang),
        color: DOMAIN_COLORS[code],
        now: last.levels[code],
        start: hasStart ? start.levels[code] : null,
      }));
    }
    const lessons = points.filter((p) => p.kind === "lesson" && (!fromIso || p.at >= fromIso));
    specialistData = {
      levels,
      levelsAt: last?.at ?? null,
      lessons: lessons.slice(-MAX_LESSON_ROWS).map((p) => ({ at: p.at, rated: p.rated, stopped: p.stopped, avgQ: p.avgQ })),
      lessonsTotal: lessons.length,
    };
  }

  return {
    audience,
    locale,
    generatedAt: report.to,
    childName: report.childName,
    centerName: report.centerName,
    specialist: report.specialist,
    period: report.period,
    from: report.from,
    to: report.to,
    neverStarted,
    lessonsCount: report.lessonsCount,
    exercises,
    better: report.better.map((d) => DOMAIN_PARENT_TEXT[d].better),
    working: report.working.map((d) => (neverStarted ? DOMAIN_PARENT_TEXT[d].what : DOMAIN_PARENT_TEXT[d].working)),
    stops: report.stops.map((s) => ({ exercise: s.exercise, reason: s.reason, demo: s.demo })),
    home,
    demoNoteIn,
    headerImage,
    demoDataNote: child.isDemo ? DEMO_DATA_NOTE : null,
    specialistData,
  };
}
