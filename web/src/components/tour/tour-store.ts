/**
 * Состояние демо-тура: внешнее хранилище (useSyncExternalStore) поверх localStorage.
 * Любой доступ к localStorage — в try/catch: в приватном режиме и в превью он может бросать или быть пустым.
 */

const STORAGE_KEY = "nuks.demoTour.v1";

export type TourStatus = "active" | "minimized" | "done";

export interface TourState {
  status: TourStatus;
  step: number;
  /** Цели тура, закреплённые при старте: ребёнок с историей занятий и его занятие на сегодня. */
  childId?: string;
  lessonId?: string;
}

/** null — тура в этом браузере ещё не было (первый визит в демо). */
export type TourSnapshot = TourState | null;

const STATUSES: readonly TourStatus[] = ["active", "minimized", "done"];

function parse(raw: string | null): TourSnapshot {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<TourState> | null;
    if (!v || !STATUSES.includes(v.status as TourStatus) || !Number.isInteger(v.step) || (v.step as number) < 0) {
      return null;
    }
    return {
      status: v.status as TourStatus,
      step: v.step as number,
      childId: typeof v.childId === "string" ? v.childId : undefined,
      lessonId: typeof v.lessonId === "string" ? v.lessonId : undefined,
    };
  } catch {
    return null;
  }
}

function read(): TourSnapshot {
  try {
    return parse(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function write(value: TourSnapshot) {
  try {
    if (value) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Хранилище недоступно — тур работает в памяти до перезагрузки.
  }
}

let cache: { loaded: boolean; value: TourSnapshot } = { loaded: false, value: null };
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function onStorage(e: StorageEvent) {
  if (e.key !== STORAGE_KEY) return;
  cache = { loaded: true, value: parse(e.newValue) };
  emit();
}

export const tourStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1) window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) window.removeEventListener("storage", onStorage);
    };
  },
  getSnapshot(): TourSnapshot {
    if (!cache.loaded) cache = { loaded: true, value: read() };
    return cache.value;
  },
  /** На сервере и при гидратации состояние неизвестно — тур ничего не рисует. */
  getServerSnapshot(): TourSnapshot | undefined {
    return undefined;
  },
  set(value: TourSnapshot) {
    cache = { loaded: true, value };
    write(value);
    emit();
  },
  update(patch: Partial<TourState>) {
    const current = tourStore.getSnapshot();
    if (!current) return;
    tourStore.set({ ...current, ...patch });
  },
};
