"use client";

/**
 * Очередь изменений экрана занятия специалиста, сделанных без связи: оценка (q), вовлечённость, заметка,
 * «Стоп» и его отмена, текущая станция. Живёт в памяти и в localStorage (ключ — id занятия), переживает
 * перезагрузку страницы и уходит на сервер строго по порядку, когда связь вернётся (use-lesson-outbox.ts).
 * Сделано по образцу очереди детского экрана (lib/kid/outbox.ts).
 *
 * В записях — то же, что уходит на сервер (включая текст заметки). На устройстве специалиста они лежат только
 * до отправки и не дольше 3 суток. Повтор записи сервер принимает без вреда: оценка, вовлечённость, заметка и
 * станция просто выставляются заново.
 */

export type LessonOp =
  | { kind: "result"; itemId: string; q?: number | null; engagement?: number | null; note?: string | null }
  | { kind: "stop"; itemId: string; reason: string; details: string | null }
  | { kind: "unstop"; itemId: string }
  | { kind: "index"; position: number };

export interface LessonOutboxEntry {
  id: string;
  /** Когда изменение сделано (мс). */
  at: number;
  op: LessonOp;
}

const PREFIX = "nuks-lesson-outbox:";
const MAX_AGE_MS = 72 * 3_600_000;
const MAX_ENTRIES = 300;

export const EMPTY_LESSON_OUTBOX: readonly LessonOutboxEntry[] = Object.freeze([]);

const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;
const isScore = (v: unknown, min: number, max: number) =>
  v === undefined || v === null || (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max);

function isOp(value: unknown): value is LessonOp {
  if (!value || typeof value !== "object") return false;
  const op = value as Record<string, unknown>;
  switch (op.kind) {
    case "result":
      return (
        isId(op.itemId) &&
        isScore(op.q, 0, 3) &&
        isScore(op.engagement, 1, 5) &&
        (op.note === undefined || op.note === null || typeof op.note === "string") &&
        (op.q !== undefined || op.engagement !== undefined || op.note !== undefined)
      );
    case "stop":
      return isId(op.itemId) && typeof op.reason === "string" && (op.details === null || typeof op.details === "string");
    case "unstop":
      return isId(op.itemId);
    case "index":
      return typeof op.position === "number" && Number.isInteger(op.position) && op.position >= 0;
    default:
      return false;
  }
}

function isEntry(value: unknown): value is LessonOutboxEntry {
  if (!value || typeof value !== "object") return false;
  const e = value as Partial<LessonOutboxEntry>;
  return typeof e.id === "string" && typeof e.at === "number" && isOp(e.op);
}

/** Те же поля результата (q / вовлечённость / заметка) — новая запись заменяет предыдущую. */
function sameFields(a: Extract<LessonOp, { kind: "result" }>, b: Extract<LessonOp, { kind: "result" }>): boolean {
  return (
    a.itemId === b.itemId &&
    (a.q === undefined) === (b.q === undefined) &&
    (a.engagement === undefined) === (b.engagement === undefined) &&
    (a.note === undefined) === (b.note === undefined)
  );
}

function sameIds(a: readonly LessonOutboxEntry[], b: readonly LessonOutboxEntry[]): boolean {
  return a.length === b.length && a.every((e, i) => e.id === b[i]?.id);
}

export class LessonOutbox {
  private entries: readonly LessonOutboxEntry[] = EMPTY_LESSON_OUTBOX;
  private loaded = false;
  private seq = 0;
  private readonly listeners = new Set<() => void>();

  constructor(readonly storageKey: string | null) {}

  /** Очередь из localStorage (другая вкладка могла её изменить). Хранилище недоступно — то, что в памяти. */
  private read(): readonly LessonOutboxEntry[] {
    if (this.storageKey === null || typeof window === "undefined") return this.entries;
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) return EMPTY_LESSON_OUTBOX;
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return EMPTY_LESSON_OUTBOX;
      const now = Date.now();
      const fresh = parsed.filter(isEntry).filter((e) => now - e.at < MAX_AGE_MS);
      return fresh.length > 0 ? fresh : EMPTY_LESSON_OUTBOX;
    } catch {
      return this.entries;
    }
  }

  private load() {
    if (this.loaded || typeof window === "undefined") return;
    this.loaded = true;
    this.entries = this.read();
  }

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  private commit(next: readonly LessonOutboxEntry[]) {
    this.entries = next.length === 0 ? EMPTY_LESSON_OUTBOX : next;
    if (this.storageKey !== null) {
      try {
        if (next.length === 0) window.localStorage.removeItem(this.storageKey);
        else window.localStorage.setItem(this.storageKey, JSON.stringify(next));
      } catch {
        /* приватный режим или нет места: очередь живёт в памяти до перезагрузки страницы */
      }
    }
    this.emit();
  }

  /** Текущая очередь (стабильная ссылка, пока она не изменилась) — для useSyncExternalStore. */
  snapshot = (): readonly LessonOutboxEntry[] => {
    this.load();
    return this.entries;
  };

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  /** Подхватить изменения из другой вкладки (событие storage). */
  sync = () => {
    if (!this.loaded) return;
    const next = this.read();
    if (!sameIds(next, this.entries)) {
      this.entries = next;
      this.emit();
    }
  };

  /**
   * Поставить изменение в конец очереди. Текущая станция хранится одна (последняя); подряд идущие изменения
   * одного и того же поля упражнения схлопываются в последнее.
   */
  add(op: LessonOp): string {
    this.load();
    const current = this.read();
    let kept: readonly LessonOutboxEntry[] = current;
    if (op.kind === "index") {
      kept = current.filter((e) => e.op.kind !== "index");
    } else if (op.kind === "result") {
      const last = current[current.length - 1];
      if (last && last.op.kind === "result" && sameFields(last.op, op)) kept = current.slice(0, -1);
    }
    this.seq += 1;
    const id = `${Date.now().toString(36)}-${this.seq}-${Math.random().toString(36).slice(2, 8)}`;
    this.commit([...kept, { id, at: Date.now(), op }].slice(-MAX_ENTRIES));
    return id;
  }

  remove(id: string) {
    this.load();
    const current = this.read();
    const next = current.filter((e) => e.id !== id);
    if (next.length !== current.length) {
      this.commit(next);
    } else if (!sameIds(current, this.entries)) {
      this.entries = current;
      this.emit();
    }
  }

  clear() {
    this.load();
    if (this.entries.length > 0 || this.read().length > 0) this.commit(EMPTY_LESSON_OUTBOX);
  }
}

const boxes = new Map<string, LessonOutbox>();
const serverBox = new LessonOutbox(null);

/** Очередь занятия (одна на id занятия и вкладку). */
export function lessonOutboxFor(lessonId: string): LessonOutbox {
  if (typeof window === "undefined") return serverBox;
  let box = boxes.get(lessonId);
  if (!box) {
    box = new LessonOutbox(`${PREFIX}${lessonId}`);
    boxes.set(lessonId, box);
  }
  return box;
}

/**
 * Причина остановки для показа до ответа сервера — та же сборка, что на сервере (composeStopReason в
 * lib/dal/lessons.ts): «другое» — текст уточнения, иначе причина и уточнение через двоеточие.
 */
export function localStopReason(reason: string, details: string | null): string {
  const extra = details?.trim() ?? "";
  if (reason === "other") return extra;
  return extra ? `${reason}: ${extra}` : reason;
}

interface PendingItem {
  id: string;
  position: number;
  q: number | null;
  engagement: number | null;
  note: string | null;
  stopped: boolean;
  stopReason: string | null;
}

/**
 * Экран с учётом ещё не отправленных изменений (как withPending у детского экрана): после перезагрузки страницы
 * без связи специалист видит свои оценки, а не то, что успело дойти до сервера. Те же правила, что на сервере:
 * оценка снимает «стоп», «стоп» снимает оценку. Без изменений — те же объекты (ссылки не меняются).
 */
export function withPendingOps<T extends PendingItem>(
  items: readonly T[],
  currentIndex: number,
  ops: readonly LessonOp[],
): { items: readonly T[]; currentIndex: number } {
  if (ops.length === 0) return { items, currentIndex };
  let index = currentIndex;
  const byId = new Map(items.map((it) => [it.id, { ...it }]));
  for (const op of ops) {
    if (op.kind === "index") {
      index = op.position;
      continue;
    }
    const it = byId.get(op.itemId);
    if (!it) continue;
    if (op.kind === "result") {
      if (op.q !== undefined) {
        it.q = op.q;
        if (op.q !== null) {
          it.stopped = false;
          it.stopReason = null;
        }
      }
      if (op.engagement !== undefined) it.engagement = op.engagement;
      if (op.note !== undefined) it.note = op.note?.trim() || null;
    } else if (op.kind === "stop") {
      it.stopped = true;
      it.stopReason = localStopReason(op.reason, op.details);
      it.q = null;
    } else {
      it.stopped = false;
      it.stopReason = null;
    }
  }
  return { items: items.map((it) => byId.get(it.id) ?? it), currentIndex: index };
}
