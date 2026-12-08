"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EMPTY_LESSON_OUTBOX, lessonOutboxFor, type LessonOp } from "./lesson-outbox";

/**
 * Итог одной попытки отправить изменение:
 *  ok       — сервер принял;
 *  rejected — сервер проверил и отказал (занятие уже завершено, согласие отозвано…): запись удаляется;
 *  network  — нет связи или запрос завис: запись ждёт, повтор с растущей паузой;
 *  paused   — страница уходит (сессия истекла → вход): запись ждёт следующего открытия занятия;
 *  failed   — другая ошибка сервера: повтор с паузой; после нескольких подряд — «не получается отправить».
 */
export type SendOutcome =
  | { kind: "ok" }
  | { kind: "rejected"; error: string }
  | { kind: "network" }
  | { kind: "paused" }
  | { kind: "failed" };

/** Что стало с изменением, которого ждали: отправлено, ждёт в очереди или отклонено сервером. */
export type Delivery = "sent" | "queued" | "rejected";

export const LESSON_SYNC = {
  retryBaseMs: 2_000,
  retryMaxMs: 30_000,
  /** Server Action без ответа дольше 20 с считаем потерянным (повтор безвреден). */
  sendTimeoutMs: 20_000,
  /** Сколько диалог «Стоп» и заметка ждут ответа, прежде чем считать изменение сохранённым на устройстве. */
  waitMs: 6_000,
  /** После стольких ошибок сервера подряд просим обновить страницу. */
  stuckAfter: 3,
} as const;

/** Ошибка вызова Server Action → итог попытки (см. SendOutcome). */
export function classifyActionError(error: unknown, accessLostMessage: string): SendOutcome {
  const digest =
    typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest) : "";
  if (digest.startsWith("NEXT_REDIRECT")) return { kind: "paused" };
  // notFound(): занятие больше недоступно (например, ребёнка передали другому специалисту).
  if (digest.startsWith("NEXT_HTTP_ERROR_FALLBACK")) return { kind: "rejected", error: accessLostMessage };
  if (error instanceof TypeError || (typeof navigator !== "undefined" && !navigator.onLine)) return { kind: "network" };
  return { kind: "failed" };
}

function subscribeOnline(fn: () => void) {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
}

function withTimeout(promise: Promise<SendOutcome>, ms: number): Promise<SendOutcome> {
  let timer: number | undefined;
  const timeout = new Promise<SendOutcome>((resolve) => {
    timer = window.setTimeout(() => resolve({ kind: "network" }), ms);
  });
  return Promise.race([promise, timeout]).finally(() => window.clearTimeout(timer));
}

export interface LessonOutboxOptions {
  lessonId: string;
  /** Одна попытка отправить изменение (вызов Server Action). */
  send: (op: LessonOp) => Promise<SendOutcome>;
  /**
   * Сервер отказал (по одному разу на текст ошибки за проход очереди). afterOffline — изменение было сделано
   * без связи и ждало в очереди (специалист мог уже уйти с этой станции).
   */
  onRejected: (error: string, info: { afterOffline: boolean }) => void;
  /** Очередь, копившаяся без связи, отправлена. */
  onSynced: () => void;
  /** Изменение обработано сервером: accepted — принято (уже на сервере), иначе отклонено. */
  onSettled?: (op: LessonOp, accepted: boolean) => void;
}

/**
 * Отправка изменений экрана занятия через очередь (lesson-outbox.ts): строго по порядку, по одному.
 * Без сети (navigator.onLine = false) не пытаемся, ждём события online; при ошибке связи — повтор
 * через 2, 4, 8… до 30 с. Новая запись всегда встаёт в конец: прямой вызов «в обход» мог бы обогнать
 * отложенные изменения и сервер получил бы их в неправильном порядке.
 */
export function useLessonOutbox({ lessonId, send, onRejected, onSynced, onSettled }: LessonOutboxOptions) {
  const outbox = useMemo(() => lessonOutboxFor(lessonId), [lessonId]);
  const entries = useSyncExternalStore(outbox.subscribe, outbox.snapshot, () => EMPTY_LESSON_OUTBOX);
  const browserOnline = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [linkDown, setLinkDown] = useState(false);
  const [sending, setSending] = useState(false);
  const [stuck, setStuck] = useState(false);

  const callbacks = useRef({ send, onRejected, onSynced, onSettled });
  useEffect(() => {
    callbacks.current = { send, onRejected, onSynced, onSettled };
  });

  const flushing = useRef(false);
  const retry = useRef<{ timer?: number; delay: number }>({ delay: LESSON_SYNC.retryBaseMs });
  const failures = useRef(0);
  /** Были изменения, отложенные из-за связи, — после отправки скажем «всё отправлено». */
  const heldBack = useRef(false);
  const waiters = useRef(new Map<string, (d: Delivery) => void>());
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const unloadAllowed = useRef(false);

  const settle = useCallback((id: string, delivery: Delivery) => {
    const fn = waiters.current.get(id);
    if (!fn) return;
    waiters.current.delete(id);
    fn(delivery);
  }, []);

  const settleAllQueued = useCallback(() => {
    for (const e of outbox.snapshot()) settle(e.id, "queued");
  }, [outbox, settle]);

  const scheduleRetry = useCallback(() => {
    const r = retry.current;
    window.clearTimeout(r.timer);
    const delay = r.delay;
    r.delay = Math.min(delay * 2, LESSON_SYNC.retryMaxMs);
    r.timer = window.setTimeout(() => void flushRef.current(), delay);
  }, []);

  const flush = useCallback(async (): Promise<void> => {
    if (flushing.current || outbox.snapshot().length === 0) return;
    if (!navigator.onLine) {
      heldBack.current = true;
      settleAllQueued();
      return;
    }
    flushing.current = true;
    setSending(true);
    window.clearTimeout(retry.current.timer);
    const reported = new Set<string>();
    let sent = 0;
    try {
      for (;;) {
        const entry = outbox.snapshot()[0];
        if (!entry) break;
        const outcome = await withTimeout(
          callbacks.current.send(entry.op).catch((): SendOutcome => ({ kind: "failed" })),
          LESSON_SYNC.sendTimeoutMs,
        );
        if (outcome.kind === "network" || outcome.kind === "paused" || outcome.kind === "failed") {
          heldBack.current = true;
          if (outcome.kind === "network") setLinkDown(true);
          if (outcome.kind === "failed") {
            failures.current += 1;
            if (failures.current >= LESSON_SYNC.stuckAfter) setStuck(true);
          }
          settleAllQueued();
          scheduleRetry();
          return;
        }
        failures.current = 0;
        setStuck(false);
        setLinkDown(false);
        // Сначала — в «подтверждённое» состояние экрана, потом из очереди: в одном кадре, без мигания значений.
        callbacks.current.onSettled?.(entry.op, outcome.kind === "ok");
        outbox.remove(entry.id);
        if (outcome.kind === "rejected") {
          settle(entry.id, "rejected");
          if (!reported.has(outcome.error)) {
            reported.add(outcome.error);
            callbacks.current.onRejected(outcome.error, { afterOffline: heldBack.current });
          }
        } else {
          sent += 1;
          settle(entry.id, "sent");
        }
      }
      retry.current.delay = LESSON_SYNC.retryBaseMs;
      if (heldBack.current) {
        heldBack.current = false;
        if (sent > 0) callbacks.current.onSynced();
      }
    } finally {
      flushing.current = false;
      setSending(false);
    }
  }, [outbox, settle, settleAllQueued, scheduleRetry]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  useEffect(() => {
    const wake = () => {
      retry.current.delay = LESSON_SYNC.retryBaseMs;
      void flushRef.current();
    };
    const onOnline = () => {
      setLinkDown(false);
      wake();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") wake();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === outbox.storageKey) outbox.sync();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("storage", onStorage);
    // Страницу открыли заново, а в очереди остались изменения прошлого раза (сделанные без связи) — отправляем сразу.
    if (outbox.snapshot().length > 0) {
      heldBack.current = true;
      wake();
    }
    const r = retry.current;
    const pendingWaiters = waiters.current;
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("storage", onStorage);
      window.clearTimeout(r.timer);
      pendingWaiters.forEach((fn) => fn("queued"));
      pendingWaiters.clear();
    };
  }, [outbox]);

  // Закрыть вкладку с неотправленными изменениями: браузер переспросит (они сохранены и уйдут при следующем открытии).
  const hasPending = entries.length > 0;
  useEffect(() => {
    if (!hasPending) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (unloadAllowed.current) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasPending]);

  /** Поставить изменение в очередь и сразу попробовать отправить. */
  const enqueue = useCallback(
    (op: LessonOp): string => {
      const id = outbox.add(op);
      void flush();
      return id;
    },
    [outbox, flush],
  );

  /** То же, но с ожиданием: отправлено, сохранено на устройстве (нет связи / долго нет ответа) или отклонено. */
  const deliver = useCallback(
    (op: LessonOp, waitMs: number = LESSON_SYNC.waitMs): Promise<Delivery> => {
      const id = outbox.add(op);
      const result = new Promise<Delivery>((resolve) => {
        const timer = window.setTimeout(() => {
          waiters.current.delete(id);
          resolve("queued");
        }, waitMs);
        waiters.current.set(id, (delivery) => {
          window.clearTimeout(timer);
          resolve(delivery);
        });
      });
      void flush();
      return result;
    },
    [outbox, flush],
  );

  /** Опрос состояния не дошёл до сервера (ошибка сети). */
  const reportOffline = useCallback(() => setLinkDown(true), []);

  /** Опрос состояния прошёл: связь есть — отправить очередь, если она ждёт. */
  const reportOnline = useCallback(() => {
    setLinkDown(false);
    if (outbox.snapshot().length > 0 && !flushing.current) {
      retry.current.delay = LESSON_SYNC.retryBaseMs;
      void flush();
    }
  }, [outbox, flush]);

  /** «Отправить сейчас» — без ожидания паузы повтора. */
  const flushNow = useCallback(() => {
    retry.current.delay = LESSON_SYNC.retryBaseMs;
    void flush();
  }, [flush]);

  /** Очередь больше не нужна (занятие отменено). */
  const clear = useCallback(() => {
    settleAllQueued();
    outbox.clear();
  }, [outbox, settleAllQueued]);

  /** Перезагрузить страницу без вопроса браузера (изменения сохранены и уйдут после загрузки). */
  const reload = useCallback(() => {
    unloadAllowed.current = true;
    window.location.reload();
  }, []);

  return {
    /** Сколько изменений ждут отправки. */
    pending: entries.length,
    /** Изменения в очереди (по порядку) — чтобы показать их на экране, пока они не дошли до сервера. */
    entries,
    /** Связи нет: браузер офлайн или последняя попытка не дошла до сервера. */
    offline: !browserOnline || linkDown,
    /** Идёт отправка очереди. */
    sending,
    /** Сервер несколько раз подряд ответил ошибкой — нужна перезагрузка страницы. */
    stuck,
    enqueue,
    deliver,
    reportOffline,
    reportOnline,
    flushNow,
    clear,
    reload,
  };
}
