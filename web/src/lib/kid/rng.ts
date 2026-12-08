/**
 * Детерминированная случайность детского режима (как в движке: mulberry32 от сида).
 * Сид мини-игр выводится из id занятия, поэтому последовательности воспроизводимы.
 */

/** FNV-1a (32 бита): строка → беззнаковый сид. */
export function seedFromString(value: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: быстрый ГПСЧ с 32-битным состоянием. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Сид «Зоркого глаза» и «Светлячков» для занятия. */
export function gameSeed(lessonId: string, kind: "gonogo" | "sequence"): number {
  return seedFromString(`${lessonId}:${kind}`);
}

/**
 * Цепочка «Светлячков» для попытки: `length` разных клеток поля 3×3 (как в пробах Корси).
 * Детерминирована по (seed, attempt).
 */
export function fireflySequence(seed: number, attempt: number, length: number, cells = 9): number[] {
  const rnd = mulberry32((seed ^ Math.imul(attempt + 1, 0x9e3779b1)) >>> 0);
  const pool = Array.from({ length: cells }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  return pool.slice(0, Math.max(1, Math.min(cells, length)));
}
