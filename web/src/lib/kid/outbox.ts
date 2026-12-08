"use client";

import { seedFromString } from "./rng";
import type { KidEvent, KidState, KidStationStatus } from "./types";

/**
 * Очередь неотправленных событий детского экрана: «Готово!» и итог мини-игры не теряются при обрыве связи.
 * Хранится в памяти и в localStorage (ключ — хэш токена, сам токен не сохраняем), поэтому переживает
 * перезагрузку страницы. Переходы («go») сюда не попадают: устаревший переход после восстановления связи
 * перебил бы выбор специалиста. Сервер принимает повтор события без вреда (см. lib/dal/kid.ts → recordKidEvent).
 */

export type OutboxEvent = Extract<KidEvent, { type: "done" | "game" }>;

export interface OutboxEntry {
  id: string;
  /** Когда событие случилось (мс). Очень старые записи (> 12 ч) не отправляем. */
  at: number;
  event: OutboxEvent;
}

const PREFIX = "nuks-kid-outbox:";
const MAX_AGE_MS = 12 * 3_600_000;
const MAX_ENTRIES = 50;

export const EMPTY_OUTBOX: readonly OutboxEntry[] = Object.freeze([]);

function isEntry(value: unknown): value is OutboxEntry {
  if (!value || typeof value !== "object") return false;
  const e = value as Partial<OutboxEntry>;
  const ev = e.event as Partial<OutboxEvent> | undefined;
  return (
    typeof e.id === "string" &&
    typeof e.at === "number" &&
    !!ev &&
    (ev.type === "done" || ev.type === "game") &&
    typeof ev.position === "number"
  );
}

function sameStation(a: OutboxEvent, b: OutboxEvent): boolean {
  return a.position === b.position && a.exerciseId === b.exerciseId;
}

export class KidOutbox {
  private entries: readonly OutboxEntry[] = EMPTY_OUTBOX;
  private loaded = false;
  private seq = 0;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly storageKey: string | null) {}

  private load() {
    if (this.loaded || this.storageKey === null || typeof window === "undefined") return;
    this.loaded = true;
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return;
      const now = Date.now();
      const fresh = parsed.filter(isEntry).filter((e) => now - e.at < MAX_AGE_MS);
      if (fresh.length > 0) this.entries = fresh;
    } catch {
      /* хранилище недоступно или запись повреждена — начинаем с пустой очереди */
    }
  }

  private commit(next: readonly OutboxEntry[]) {
    this.entries = next.length === 0 ? EMPTY_OUTBOX : next;
    if (this.storageKey !== null) {
      try {
        if (next.length === 0) window.localStorage.removeItem(this.storageKey);
        else window.localStorage.setItem(this.storageKey, JSON.stringify(next));
      } catch {
        /* приватный режим: очередь живёт до перезагрузки страницы */
      }
    }
    this.listeners.forEach((fn) => fn());
  }

  /** Текущая очередь (стабильная ссылка, пока очередь не изменилась) — для useSyncExternalStore. */
  snapshot = (): readonly OutboxEntry[] => {
    this.load();
    return this.entries;
  };

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  /**
   * Поставить событие в очередь. «Готово!» по станции хранится один раз (вернётся id уже стоящего события),
   * у мини-игры — только последний результат.
   */
  add(event: OutboxEvent): string {
    const current = this.snapshot();
    if (event.type === "done") {
      const existing = current.find((e) => e.event.type === "done" && sameStation(e.event, event));
      if (existing) return existing.id;
    }
    const kept =
      event.type === "game" ? current.filter((e) => !(e.event.type === "game" && sameStation(e.event, event))) : current;
    this.seq += 1;
    const id = `${Date.now().toString(36)}-${this.seq}-${Math.random().toString(36).slice(2, 8)}`;
    this.commit([...kept, { id, at: Date.now(), event }].slice(-MAX_ENTRIES));
    return id;
  }

  remove(id: string) {
    const current = this.snapshot();
    if (!current.some((e) => e.id === id)) return;
    this.commit(current.filter((e) => e.id !== id));
  }

  clear() {
    if (this.snapshot().length > 0) this.commit(EMPTY_OUTBOX);
  }
}

const boxes = new Map<string, KidOutbox>();
const serverBox = new KidOutbox(null);

/** Очередь экрана этого занятия (одна на токен и вкладку). */
export function outboxFor(token: string): KidOutbox {
  if (typeof window === "undefined") return serverBox;
  let box = boxes.get(token);
  if (!box) {
    box = new KidOutbox(`${PREFIX}${seedFromString(token).toString(36)}`);
    boxes.set(token, box);
  }
  return box;
}

/**
 * Состояние экрана с учётом ещё не отправленных событий: станция с «Готово!» или итогом игры уже со звёздочкой,
 * а текущая станция сдвигается так же, как сдвинет её сервер (только если отмеченная станция — текущая).
 * Ребёнок не проходит станцию повторно, пока планшет без связи.
 */
export function withPending(state: KidState, pending: readonly OutboxEntry[]): KidState {
  if (pending.length === 0 || state.lessonStatus === "completed") return state;
  const done = new Set<number>();
  let current = state.current;
  for (const { event } of pending) {
    const index = state.stations.findIndex(
      (s) => s.position === event.position && (event.exerciseId === undefined || s.exerciseId === event.exerciseId),
    );
    const station = state.stations[index];
    if (!station) continue;
    done.add(station.position);
    const next = state.stations[index + 1];
    if (event.type === "done" && current === station.position && next) current = next.position;
  }
  if (done.size === 0) return state;

  const stations = state.stations.map((s) => {
    const isDone = s.done || done.has(s.position);
    const status: KidStationStatus = s.position === current ? "current" : isDone ? "done" : "pending";
    return isDone === s.done && status === s.status ? s : { ...s, done: isDone, status };
  });
  const last = stations[stations.length - 1];
  return {
    ...state,
    current,
    stations,
    stars: stations.filter((s) => s.done).length,
    allDone:
      stations.length === 0 ||
      current === null ||
      stations.every((s) => s.done) ||
      (current === last?.position && last.done),
  };
}
