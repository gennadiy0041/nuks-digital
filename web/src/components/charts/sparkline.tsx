/**
 * Спарклайн для плитки домена: линия в приглушённом тоне, последняя точка — цветом домена.
 * Ось 0–100 общая для всех плиток, чтобы их можно было сравнивать. Декоративный: числа есть в плитке и таблице.
 */
export function Sparkline({
  values,
  color,
  className,
  min = 0,
  max = 100,
}: {
  values: number[];
  color: string;
  className?: string;
  min?: number;
  max?: number;
}) {
  const w = 120;
  const h = 32;
  const pad = 3;
  if (values.length === 0) return null;
  const x = (i: number) => (values.length === 1 ? w / 2 : pad + (i * (w - pad * 2)) / (values.length - 1));
  const span = Math.max(1, max - min);
  const y = (v: number) => pad + (1 - (Math.min(max, Math.max(min, v)) - min) / span) * (h - pad * 2);
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = values[values.length - 1] ?? 0;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={className} aria-hidden>
      {values.length > 1 && (
        <polyline
          points={pts}
          fill="none"
          stroke="var(--muted-foreground)"
          strokeOpacity={0.55}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
      <circle cx={x(values.length - 1)} cy={y(last)} r={3.5} fill={color} stroke="#ffffff" strokeWidth={1.5} />
    </svg>
  );
}
