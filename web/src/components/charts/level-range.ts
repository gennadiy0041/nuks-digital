/**
 * Общий «круглый» диапазон оси уровней (шкала 0–100) для графика динамики и спарклайнов:
 * с запасом 5 пунктов, кратно 10, не уже 40 пунктов — чтобы не раздувать мелкие колебания.
 */
export function levelRange(values: number[]): { lo: number; hi: number; ticks: number[] } {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return { lo: 0, hi: 100, ticks: [0, 25, 50, 75, 100] };
  let lo = Math.max(0, Math.floor((Math.min(...finite) - 5) / 10) * 10);
  let hi = Math.min(100, Math.ceil((Math.max(...finite) + 5) / 10) * 10);
  while (hi - lo < 40 && (lo > 0 || hi < 100)) {
    if (lo > 0) lo -= 10;
    if (hi - lo < 40 && hi < 100) hi += 10;
  }
  const step = hi - lo > 60 ? 20 : 10;
  const ticks: number[] = [];
  for (let v = lo; v <= hi; v += step) ticks.push(v);
  return { lo, hi, ticks };
}
