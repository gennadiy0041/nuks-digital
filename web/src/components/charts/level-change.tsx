import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import type { DomainCode } from "@nuks/engine";
import { DOMAIN_COLORS } from "@/lib/domains";
import { cn } from "@/lib/utils";

export interface LevelChangeRow {
  domain: DomainCode;
  name: string;
  before: number;
  after: number;
}

/**
 * «До → после» по каждому домену: гантель на шкале 0–100 (кольцо — до, точка — после), значения подписаны текстом.
 * Цвет домена — только у меток; числа и подписи — текстовыми токенами. Направление — иконкой и знаком, не цветом.
 */
export function LevelChangeList({
  rows,
  labels,
}: {
  rows: LevelChangeRow[];
  labels: { before: string; after: string; unchanged: string };
}) {
  return (
    <div className="space-y-1">
      <div className="hidden items-center gap-3 px-1 pb-1 text-xs text-muted-foreground sm:flex" aria-hidden>
        <span className="w-44 shrink-0" />
        <span className="flex flex-1 justify-between tabular-nums">
          <span>0</span>
          <span>50</span>
          <span>100</span>
        </span>
        <span className="w-32 shrink-0" />
      </div>
      <ul className="divide-y">
        {rows.map((r) => {
          const delta = r.after - r.before;
          const lo = Math.min(r.before, r.after);
          const hi = Math.max(r.before, r.after);
          const color = DOMAIN_COLORS[r.domain];
          return (
            <li
              key={r.domain}
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3"
              title={`${r.name}: ${labels.before} ${r.before} → ${labels.after} ${r.after}`}
            >
              <span className="flex w-44 shrink-0 items-center gap-2 text-sm font-medium">
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
                {r.name}
              </span>
              <span className="relative block h-6 flex-1" aria-hidden>
                <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" />
                <span className="absolute top-1/2 left-1/2 h-2 w-px -translate-y-1/2 bg-border" />
                <span
                  className="absolute top-1/2 h-0.5 -translate-y-1/2 rounded-full"
                  style={{ left: `${lo}%`, width: `${hi - lo}%`, backgroundColor: color, opacity: 0.45 }}
                />
                <span
                  className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-card"
                  style={{ left: `${r.before}%`, borderColor: color }}
                />
                <span
                  className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card"
                  style={{ left: `${r.after}%`, backgroundColor: color }}
                />
              </span>
              <span className="flex w-32 shrink-0 items-center justify-between gap-2 text-sm whitespace-nowrap tabular-nums sm:justify-end">
                <span>
                  <span className="sr-only">{labels.before} </span>
                  {r.before} → <span className="sr-only">{labels.after} </span>
                  <span className="font-semibold">{r.after}</span>
                </span>
                <span
                  className={cn(
                    "inline-flex min-w-12 items-center justify-end gap-0.5 text-xs font-semibold",
                    delta === 0 && "font-normal text-muted-foreground",
                  )}
                >
                  {delta > 0 ? (
                    <ArrowUp className="size-3.5" aria-hidden />
                  ) : delta < 0 ? (
                    <ArrowDown className="size-3.5" aria-hidden />
                  ) : (
                    <Minus className="size-3.5" aria-hidden />
                  )}
                  {delta === 0 ? (
                    <span className="sr-only">{labels.unchanged}</span>
                  ) : (
                    `${delta > 0 ? "+" : "−"}${Math.abs(delta)}`
                  )}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
