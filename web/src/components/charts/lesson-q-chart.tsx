"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { dateFormatter, formatNumber } from "@/lib/format";

/**
 * Средняя оценка (0–3) по каждому занятию. Один ряд — один цвет, без легенды (заголовок называет ряд).
 * Подпись значения — только у последнего занятия; остальные значения — в подсказке и таблице.
 */

export interface LessonQPoint {
  id: string;
  at: string;
  avgQ: number;
  rated: number;
  stopped: number;
}

const BAR = "#3f5875"; // --denim-dark: 7,3:1 на белом

export function LessonQChart({ points }: { points: LessonQPoint[] }) {
  const t = useTranslations("lesson.dynamics.q");
  const locale = useLocale();
  // Даты и оценки — на языке интерфейса: «8 дек.» / «8 жел.» / «8 Dec», «2,1» / «2.1».
  const tickFmt = dateFormatter(locale, { day: "numeric", month: "short" });
  const longFmt = dateFormatter(locale, { day: "numeric", month: "long" });
  const fmt = (x: number) => formatNumber(x, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const data = points.map((p, i) => ({ ...p, label: tickFmt.format(Date.parse(p.at)), last: i === points.length - 1 }));

  function renderTooltip(props: TooltipContentProps) {
    const row = props.payload?.[0]?.payload as (LessonQPoint & { label: string }) | undefined;
    if (!props.active || !row) return null;
    return (
      <div className="rounded-xl border bg-card px-3 py-2 text-sm shadow-lg">
        <p className="text-base font-semibold tabular-nums">{t("value", { value: fmt(row.avgQ) })}</p>
        <p className="text-muted-foreground">{longFmt.format(Date.parse(row.at))}</p>
        <p className="text-xs text-muted-foreground">
          {t("rated", { count: row.rated })}
          {row.stopped > 0 ? ` · ${t("stopped", { count: row.stopped })}` : ""}
        </p>
      </div>
    );
  }

  return (
    <div className="h-56 w-full" role="img" aria-label={t("ariaLabel")}>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 224 }}>
        <BarChart data={data} margin={{ top: 22, right: 8, bottom: 0, left: 0 }} barCategoryGap="30%">
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: "var(--input)" }}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            interval="preserveStartEnd"
            minTickGap={10}
          />
          <YAxis
            domain={[0, 3]}
            ticks={[0, 1, 2, 3]}
            width={28}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
          />
          <Tooltip
            content={renderTooltip}
            cursor={{ fill: "var(--secondary)", fillOpacity: 0.6 }}
            isAnimationActive={false}
          />
          <Bar dataKey="avgQ" fill={BAR} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
            <LabelList
              position="top"
              fill="var(--foreground)"
              fontSize={12}
              fontWeight={600}
              formatter={(v: unknown) => (typeof v === "number" ? fmt(v) : "")}
              valueAccessor={(entry: { payload?: { last?: boolean; avgQ?: number } }) =>
                entry.payload?.last ? entry.payload.avgQ : undefined
              }
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
