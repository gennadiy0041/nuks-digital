import "server-only";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import {
  BADGES,
  GAME_THRESHOLDS,
  badgeText,
  exerciseText,
  getExercise,
  goNoGoMetrics,
  goNoGoSchedule,
  levelForXp,
  levelName,
  sequenceMetrics,
  type BadgeKey,
  type GameMetrics,
} from "@nuks/engine";
import { z } from "zod";
import { clientIp } from "@/lib/auth/client-ip";
import { childScope, type AuthContext } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";
import { COACHES, coachForExercise, isCoachKey } from "@/lib/coaches";
import { assertChildWritable, getAccessibleLesson } from "@/lib/dal/access";
import { consumeRateLimit, resetRateLimit, type RateRule } from "@/lib/dal/pilot";
import { getSettings, getSettingsFor } from "@/lib/dal/settings";
import { prisma } from "@/lib/db";
import { toJson } from "@/lib/engine-adapter";
import { coachMedia } from "@/lib/kid/media";
import { gameSeed } from "@/lib/kid/rng";
import { FIREFLY_RULES, PAIR_CODE_LENGTH, PAIR_CODE_TTL_MIN } from "@/lib/kid/rules";
import type {
  KidApiError,
  KidGame,
  KidLang,
  KidReward,
  KidRole,
  KidSlot,
  KidState,
  KidStation,
} from "@/lib/kid/types";

/**
 * Детский экран: доступ к ОДНОМУ занятию по непрозрачному токену (Lesson.kidToken, 32 случайных байта base64url)
 * без входа в систему. Планшет подключается 8-значным кодом (15 минут, одноразовый) или QR-кодом со ссылкой.
 * Каждое «Подключить планшет» выдаёт НОВЫЙ токен: прежние устройства и ссылки этого занятия отключаются.
 * Токен перестаёт работать, когда занятие отменено, и через 12 часов после завершения.
 * Ребёнок получает минимум данных: имя (displayName), тренера, названия упражнений и их статусы
 * (протокол упражнения из каталога — для специалиста, на экран ребёнка он не уходит).
 */

const CODE_TTL_MS = PAIR_CODE_TTL_MIN * 60_000;
const TOKEN_TTL_AFTER_COMPLETE_MS = 12 * 3_600_000;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const CODE_RE = new RegExp(`^\\d{${PAIR_CODE_LENGTH}}$`);
const CODE_SPACE = 10 ** PAIR_CODE_LENGTH;
const PIN_RE = /^\d{4}$/;

/**
 * Подбор кода подключения (10⁸ вариантов). Попытка списывается ДО проверки кода одним условным UPDATE
 * (lib/dal/pilot.ts → consumeRateLimit), поэтому параллельные запросы не проскакивают лимит.
 * Сначала — лимит адреса: не больше 10 попыток за 10 минут (успешное подключение обнуляет счётчик)…
 */
const PAIR_IP_RULE: RateRule = { window: 600, max: 10 };
/**
 * …затем общий потолок попыток на весь сервис — против подбора с множества адресов: 1000 попыток за 10 минут
 * против 10⁸ кодов. Он списывается только с попыток, прошедших лимит адреса, поэтому один клиент исчерпать его
 * не может (максимум 10 попыток за окно); нужны сотни адресов. QR-код и «Открыть на этом устройстве» от него
 * не зависят — экран ввода кода в этом случае подсказывает взрослому QR-код.
 */
const PAIR_GLOBAL_RULE: RateRule = { window: 600, max: 1000 };
/** Код выхода: не больше 5 попыток за 5 минут на занятие (верный код обнуляет счётчик). */
const PIN_RULE: RateRule = { window: 300, max: 5 };

export class KidAccessClosedError extends Error {
  constructor() {
    super("Занятие завершено или отменено: экран ребёнка недоступен.");
  }
}

export function isKidToken(value: string | null | undefined): value is string {
  return !!value && TOKEN_RE.test(value);
}

/**
 * Хэш адреса клиента (сам адрес не храним). Адрес — по общим правилам всех лимитов (lib/auth/client-ip.ts):
 * только X-Real-IP, который ставит наш прокси (Caddy: `header_up X-Real-IP {remote_host}`, edge-прокси Railway)
 * поверх значения клиента; X-Forwarded-For не читаем — его первое значение задаёт сам клиент. IPv6 сворачивается
 * до /64, чтобы один клиент не перебирал адреса своей подсети. Нет доверенного адреса — все такие запросы делят
 * один счётчик.
 */
export function hashClientIp(headers: Headers): string {
  return createHash("sha256")
    .update(`kid:${clientIp(headers)}:${process.env.BETTER_AUTH_SECRET ?? ""}`)
    .digest("hex")
    .slice(0, 32);
}

/* ───────────────────────── Специалист: выдать доступ ───────────────────────── */

async function uniqueCode(now: Date): Promise<string> {
  for (let i = 0; i < 25; i++) {
    const code = String(randomInt(0, CODE_SPACE)).padStart(PAIR_CODE_LENGTH, "0");
    const taken = await prisma.lesson.count({ where: { kidCode: code, kidCodeExpiresAt: { gt: now } } });
    if (taken === 0) return code;
  }
  throw new Error("Не удалось подобрать свободный код подключения");
}

export interface KidAccess {
  token: string;
  code: string | null;
  expiresAt: Date | null;
  pairedAt: Date | null;
  /** Прежний токен заменён: устройства, подключённые к занятию раньше, отключены. */
  revokedPrevious: boolean;
}

/**
 * Выдать доступ к детскому экрану занятия: токен и новый 8-значный код на 15 минут.
 * `resetPairing` — новое подключение планшета: НОВЫЙ токен (прежние планшеты, телефоны и ссылки этого занятия
 * отключаются) и сброс отметки «планшет подключён». Без него токен создаётся один раз и переиспользуется
 * («Открыть на этом устройстве»).
 */
export async function issueKidAccess(
  ctx: AuthContext,
  lessonId: string,
  opts: { code?: boolean; resetPairing?: boolean } = {},
): Promise<KidAccess> {
  const lesson = await getAccessibleLesson(ctx, lessonId);
  assertChildWritable(lesson.child);
  if (lesson.status === "completed" || lesson.status === "cancelled") throw new KidAccessClosedError();

  const now = new Date();
  const token = !opts.resetPairing && lesson.kidToken ? lesson.kidToken : randomBytes(32).toString("base64url");
  const revokedPrevious = lesson.kidToken !== null && token !== lesson.kidToken;
  const withCode = opts.code !== false;
  const code = withCode ? await uniqueCode(now) : null;
  const expiresAt = withCode ? new Date(now.getTime() + CODE_TTL_MS) : null;

  await prisma.lesson.updateMany({
    where: { id: lesson.id, child: childScope(ctx) },
    data: {
      kidToken: token,
      ...(withCode ? { kidCode: code, kidCodeExpiresAt: expiresAt } : {}),
      ...(opts.resetPairing ? { kidPairedAt: null } : {}),
    },
  });
  await logAudit(ctx, "kid.pair", {
    childId: lesson.childId,
    payload: {
      lessonId: lesson.id,
      mode: withCode ? "code" : "this-device",
      ...(revokedPrevious ? { revokedPrevious: true } : {}),
    },
  });

  return {
    token,
    code: withCode ? code : (lesson.kidCodeExpiresAt && lesson.kidCodeExpiresAt > now ? lesson.kidCode : null),
    expiresAt: withCode ? expiresAt : lesson.kidCodeExpiresAt,
    pairedAt: opts.resetPairing ? null : lesson.kidPairedAt,
    revokedPrevious,
  };
}

export interface KidAccessStatus {
  lessonStatus: string;
  available: boolean;
  token: string | null;
  code: string | null;
  expiresAt: Date | null;
  pairedAt: Date | null;
  exitPin: string;
}

/** Статус подключения для панели специалиста (живой статус «планшет подключён»). */
export async function getKidAccessStatus(ctx: AuthContext, lessonId: string): Promise<KidAccessStatus> {
  const lesson = await getAccessibleLesson(ctx, lessonId);
  const settings = await getSettings(ctx);
  const now = new Date();
  const codeActive = !!lesson.kidCode && !!lesson.kidCodeExpiresAt && lesson.kidCodeExpiresAt > now;
  return {
    lessonStatus: lesson.status,
    available: (lesson.status === "planned" || lesson.status === "active") && lesson.child.status === "active",
    token: lesson.kidToken,
    code: codeActive ? lesson.kidCode : null,
    expiresAt: codeActive ? lesson.kidCodeExpiresAt : null,
    pairedAt: lesson.kidPairedAt,
    exitPin: settings.kidExitPin,
  };
}

/* ───────────────────────── Планшет: подключение по коду ───────────────────────── */

export type PairResult = { ok: true; token: string } | { ok: false; error: KidApiError };

export async function pairByCode(code: string, ipHash: string): Promise<PairResult> {
  // Попытка списывается до проверки кода: сначала лимит адреса, потом общий потолок (см. PAIR_IP_RULE).
  const perIp = await consumeRateLimit("kid-pair", ipHash, PAIR_IP_RULE);
  if (!perIp.allowed) return { ok: false, error: "rate_limited" };
  const overall = await consumeRateLimit("kid-pair-all", "all", PAIR_GLOBAL_RULE);
  if (!overall.allowed) return { ok: false, error: "rate_limited" };
  if (!CODE_RE.test(code)) return { ok: false, error: "invalid" };

  const now = new Date();
  const lesson = await prisma.lesson.findFirst({
    where: {
      kidCode: code,
      kidCodeExpiresAt: { gt: now },
      status: { in: ["planned", "active"] },
      child: { status: "active" },
    },
    select: { id: true, kidToken: true, childId: true, child: { select: { organizationId: true } } },
  });
  if (!lesson?.kidToken) return { ok: false, error: "invalid" };

  // Код одноразовый: сравнение-и-замена, чтобы два одновременных ввода одного кода не подключили два устройства.
  const claimed = await prisma.lesson.updateMany({
    where: { id: lesson.id, kidCode: code, kidCodeExpiresAt: { gt: now } },
    data: { kidPairedAt: now, kidCode: null, kidCodeExpiresAt: null },
  });
  if (claimed.count === 0) return { ok: false, error: "invalid" };
  await prisma.auditLog.create({
    data: {
      organizationId: lesson.child.organizationId,
      actorId: null,
      childId: lesson.childId,
      action: "kid.pair",
      payload: toJson({ lessonId: lesson.id, via: "tablet-code" }),
    },
  });
  await resetRateLimit("kid-pair", ipHash);
  return { ok: true, token: lesson.kidToken };
}

/* ───────────────────────── Состояние детского экрана ───────────────────────── */

async function loadLessonByToken(token: string) {
  if (!isKidToken(token)) return null;
  const lesson = await prisma.lesson.findUnique({
    where: { kidToken: token },
    include: {
      child: { select: { displayName: true, coach: true, status: true, constraints: true, organizationId: true } },
      items: { orderBy: { position: "asc" } },
    },
  });
  if (!lesson) return null;
  if (lesson.status === "cancelled") return null;
  if (lesson.status === "completed") {
    const doneAt = (lesson.completedAt ?? lesson.updatedAt).getTime();
    if (Date.now() - doneAt > TOKEN_TTL_AFTER_COMPLETE_MS) return null;
  }
  // Отозванное согласие останавливает обработку: экран ребёнка больше не работает.
  if (lesson.child.status !== "active") return null;
  return lesson;
}

type TokenLesson = NonNullable<Awaited<ReturnType<typeof loadLessonByToken>>>;
type TokenItem = TokenLesson["items"][number];

const reasonListSchema = z.array(z.looseObject({ code: z.string() }));
const outcomeSchema = z.looseObject({
  xp: z.looseObject({ total: z.number() }),
  newBadges: z.array(z.string()).optional(),
});
const modelXpSchema = z.looseObject({ xp: z.number() });

function isItemDone(item: TokenItem): boolean {
  return item.kidDoneAt !== null || item.q !== null || item.stopped || item.completedAt !== null;
}

function activeItems(lesson: TokenLesson): TokenItem[] {
  return lesson.items.filter((i) => !i.removed);
}

/**
 * Текущая станция по контракту экрана специалиста (src/lib/dal/lessons.ts → currentStationOf):
 * currentIndex — это position; текущая станция — первый НЕубранный пункт с position ≥ currentIndex.
 * Нет такого пункта — маршрут пройден. (Индекс в списке неубранных здесь НЕ используется: если специалист
 * убрал упражнение из середины плана, индексы и позиции расходятся.)
 */
function currentItem(items: TokenItem[], currentIndex: number): TokenItem | null {
  return items.find((i) => i.position >= currentIndex) ?? null;
}

function roleOf(role: string): KidRole {
  return role === "warmup" || role === "game" || role === "finish" ? role : "main";
}

function slotOf(slot: string | undefined): KidSlot {
  return slot === "move" || slot === "table" || slot === "game" || slot === "finish" ? slot : "table";
}

function gameFor(lessonId: string, kind: string | undefined): KidGame | null {
  if (kind === "gonogo") {
    return {
      kind: "gonogo",
      schedule: goNoGoSchedule(gameSeed(lessonId, "gonogo")),
      starsAt: [GAME_THRESHOLDS.gonogo.stars[0], GAME_THRESHOLDS.gonogo.stars[1]],
    };
  }
  if (kind === "sequence") {
    return {
      kind: "sequence",
      seed: gameSeed(lessonId, "sequence"),
      starsAt: [GAME_THRESHOLDS.sequence.stars[0], GAME_THRESHOLDS.sequence.stars[1]],
    };
  }
  return null;
}

function isBadgeKey(key: string): key is BadgeKey {
  return BADGES.some((b) => b.key === key);
}

/** Награды на языке экрана ребёнка (язык запроса планшета): названия уровней и значков из движка. */
function rewardFor(lesson: TokenLesson, lang: KidLang): KidReward | null {
  const outcome = outcomeSchema.safeParse(lesson.outcome);
  if (!outcome.success) return null;
  const xpGained = Math.max(0, Math.round(outcome.data.xp.total));
  const after = modelXpSchema.safeParse(lesson.modelAfter);
  const before = modelXpSchema.safeParse(lesson.modelBefore);
  const xpTotal = after.success ? after.data.xp : (before.success ? before.data.xp : 0) + xpGained;
  const lvl = levelForXp(xpTotal);
  return {
    xpGained,
    xpTotal,
    level: lvl.level,
    levelName: levelName(lvl.level, lang) || lvl.name,
    nextLevelName: lvl.next === null ? null : levelName(lvl.level + 1, lang) || null,
    progress: lvl.progress,
    badges: (outcome.data.newBadges ?? []).map((key) => ({
      key,
      name: isBadgeKey(key) ? badgeText(key, lang).name : key,
    })),
  };
}

function buildState(lesson: TokenLesson, gamification: boolean, lang: KidLang): KidState {
  const items = activeItems(lesson);
  const current = currentItem(items, lesson.currentIndex)?.position ?? null;

  const stations: KidStation[] = items.map((item) => {
    const ex = getExercise(item.exerciseId);
    const coach = coachForExercise(item.exerciseId).key;
    const done = isItemDone(item);
    return {
      position: item.position,
      exerciseId: item.exerciseId,
      role: roleOf(item.role),
      slot: slotOf(ex?.slot),
      // Только название. Инструкция каталога — протокол для специалиста («Специалист бросает мяч…», подходы,
      // подготовка инвентаря): ребёнку её не показываем и не озвучиваем, у станции своя детская фраза (kid.json).
      name: ex ? exerciseText(ex, lang).name : item.exerciseId,
      durationMin: ex?.durationMin ?? 3,
      coach,
      status: item.position === current ? "current" : done ? "done" : "pending",
      done,
      game: gameFor(lesson.id, ex?.game),
      media: coachMedia(coach, item.exerciseId),
    };
  });

  const adaptations = items.flatMap((i) => {
    const r = reasonListSchema.safeParse(i.adaptations);
    return r.success ? r.data : [];
  });
  const quiet = lesson.child.constraints.includes("sound") || adaptations.some((a) => a.code === "adapt.sound");
  const status = lesson.status === "completed" ? "completed" : lesson.status === "active" ? "active" : "planned";
  const stars = stations.filter((s) => s.done).length;

  return {
    lessonStatus: status,
    childName: lesson.child.displayName,
    coach: isCoachKey(lesson.child.coach) ? lesson.child.coach : COACHES.bear.key,
    quiet,
    gamification,
    lang,
    currentIndex: lesson.currentIndex,
    current,
    // Последняя станция отмечена — маршрут пройден (currentIndex за конец не уводим: специалист ещё оценивает).
    allDone:
      stations.length === 0 ||
      current === null ||
      stations.every((s) => s.done) ||
      (current === stations[stations.length - 1]?.position && stations[stations.length - 1]?.done === true),
    stations,
    stars,
    reward: status === "completed" && gamification ? rewardFor(lesson, lang) : null,
  };
}

/**
 * Состояние для детского экрана или null (токен неверный, занятие отменено, истекло или согласие отозвано).
 * `touch` — первое открытие экрана на устройстве: отметить «экран ребёнка подключён».
 */
export async function getKidState(
  token: string,
  opts: { lang?: KidLang; touch?: boolean } = {},
): Promise<KidState | null> {
  const lesson = await loadLessonByToken(token);
  if (!lesson) return null;
  if (opts.touch && !lesson.kidPairedAt && lesson.status !== "completed") {
    await prisma.lesson.update({ where: { id: lesson.id }, data: { kidPairedAt: new Date() } });
  }
  const settings = await getSettingsFor(lesson.specialistUserId, lesson.child.organizationId);
  return buildState(lesson, settings.gamification, opts.lang ?? "ru");
}

/* ───────────────────────── События с детского экрана ───────────────────────── */

const position = z.number().int().min(0).max(200);

const gonogoTrial = z.object({
  target: z.boolean(),
  responded: z.boolean(),
  rtMs: z.number().min(0).max(60_000).nullable(),
});

/** id упражнения станции — защита от устаревшего экрана (позиции перенумеровываются при старте занятия). */
const exerciseId = z.string().max(40).optional();

export const kidEventSchema = z.union([
  z.strictObject({ type: z.literal("done"), position, exerciseId }),
  z.strictObject({ type: z.literal("go"), position, exerciseId }),
  z.strictObject({ type: z.literal("game"), position, exerciseId, trials: z.array(gonogoTrial).min(1).max(40) }),
  z.strictObject({
    type: z.literal("game"),
    position,
    exerciseId,
    maxChain: z.number().int().min(0).max(FIREFLY_RULES.cells),
    attempts: z.number().int().min(1).max(FIREFLY_RULES.maxAttempts),
  }),
]);

export type KidEventResult =
  | { ok: true; state: KidState; stars?: 1 | 2 | 3 }
  | { ok: false; error: KidApiError; status: number };

/**
 * Событие с экрана ребёнка:
 *  - done — ребёнок нажал «Готово!»: kidDoneAt; если станция текущая и не последняя — currentIndex + 1;
 *  - go — ребёнок открыл станцию на карте: currentIndex = её индекс среди неубранных пунктов;
 *  - game — сырые данные мини-игры; метрики считаются ЗДЕСЬ (goNoGoMetrics / sequenceMetrics).
 *    gameMetrics — последней сыгранной игры. Оценку q игра пишет, пока её не поставил специалист: оценка специалиста
 *    (lessons.ts → recordResult) всегда ставит completedAt, оценка игры — нет. Поэтому повтор игры обновляет
 *    метрики и оценку игры вместе (они не расходятся), а оценку специалиста и остановленное упражнение не трогает.
 *    Все события идемпотентны: экран ребёнка повторяет их после обрыва связи.
 */
export async function recordKidEvent(token: string, raw: unknown, lang: KidLang = "ru"): Promise<KidEventResult> {
  const parsed = kidEventSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid", status: 400 };
  const ev = parsed.data;

  const lesson = await loadLessonByToken(token);
  if (!lesson) return { ok: false, error: "not_found", status: 404 };
  if (lesson.status !== "planned" && lesson.status !== "active") return { ok: false, error: "closed", status: 409 };

  const items = activeItems(lesson);
  const index = items.findIndex((i) => i.position === ev.position);
  const item = index >= 0 ? items[index] : undefined;
  if (!item) return { ok: false, error: "invalid", status: 400 };
  // Экран устарел (план изменился): пусть сначала обновится.
  if (ev.exerciseId !== undefined && ev.exerciseId !== item.exerciseId) return { ok: false, error: "closed", status: 409 };
  let stars: 1 | 2 | 3 | undefined;

  const current = currentItem(items, lesson.currentIndex);
  if (ev.type === "done") {
    await prisma.lessonItem.updateMany({ where: { id: item.id, kidDoneAt: null }, data: { kidDoneAt: new Date() } });
    const next = items[index + 1];
    if (current?.position === item.position && next) {
      // Сравнение-и-замена: если специалист уже переключил станцию, его выбор главнее.
      await prisma.lesson.updateMany({
        where: { id: lesson.id, currentIndex: lesson.currentIndex, status: { in: ["planned", "active"] } },
        data: { currentIndex: next.position },
      });
    }
  } else if (ev.type === "go") {
    if (current?.position !== item.position) {
      await prisma.lesson.updateMany({
        where: { id: lesson.id, status: { in: ["planned", "active"] } },
        data: { currentIndex: item.position },
      });
    }
  } else {
    const kind = getExercise(item.exerciseId)?.game;
    let metrics: GameMetrics;
    if ("trials" in ev) {
      if (kind !== "gonogo") return { ok: false, error: "invalid", status: 400 };
      // Цели показов берём из своего расписания, а не из запроса.
      const schedule = goNoGoSchedule(gameSeed(lesson.id, "gonogo"));
      if (ev.trials.length > schedule.length) return { ok: false, error: "invalid", status: 400 };
      metrics = goNoGoMetrics(
        ev.trials.map((t, i) => ({
          target: schedule[i] ?? t.target,
          responded: t.responded,
          rtMs: t.responded && t.rtMs !== null ? Math.round(Math.min(t.rtMs, 10_000)) : null,
        })),
      );
    } else {
      if (kind !== "sequence") return { ok: false, error: "invalid", status: 400 };
      // Цепочка начинается с 2 и растёт на 1 после удачной попытки: длиннее attempts + 1 быть не может.
      if (ev.maxChain > Math.min(FIREFLY_RULES.maxChain, ev.attempts + 1)) {
        return { ok: false, error: "invalid", status: 400 };
      }
      metrics = sequenceMetrics(ev.maxChain, ev.attempts);
    }
    await prisma.$transaction([
      prisma.lessonItem.update({ where: { id: item.id }, data: { gameMetrics: toJson(metrics) } }),
      prisma.lessonItem.updateMany({
        where: { id: item.id, stopped: false, completedAt: null },
        data: { q: metrics.q },
      }),
    ]);
    stars = metrics.stars;
  }

  const fresh = await loadLessonByToken(token);
  if (!fresh) return { ok: false, error: "not_found", status: 404 };
  const settings = await getSettingsFor(fresh.specialistUserId, fresh.child.organizationId);
  return { ok: true, state: buildState(fresh, settings.gamification, lang), stars };
}

/* ───────────────────────── Выход: код взрослого ───────────────────────── */

export type ExitResult = { ok: true } | { ok: false; error: KidApiError; status: number };

function samePin(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Проверка кода выхода (настройка специалиста kidExitPin). Не больше 5 попыток за 5 минут на занятие:
 * попытка списывается атомарно ДО сравнения, поэтому параллельные запросы не перебирают коды сверх лимита.
 */
export async function verifyExitPin(token: string, pin: string): Promise<ExitResult> {
  const lesson = await loadLessonByToken(token);
  if (!lesson) return { ok: false, error: "not_found", status: 404 };
  const limit = await consumeRateLimit("kid-pin", lesson.id, PIN_RULE);
  if (!limit.allowed) return { ok: false, error: "rate_limited", status: 429 };
  const settings = await getSettingsFor(lesson.specialistUserId, lesson.child.organizationId);
  if (!PIN_RE.test(pin) || !samePin(pin, settings.kidExitPin)) {
    return { ok: false, error: "wrong_pin", status: 403 };
  }
  await resetRateLimit("kid-pin", lesson.id);
  return { ok: true };
}
