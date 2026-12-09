"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Symbols,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type { DomainCode } from "@nuks/engine";
import { dateFormatter, formatNumber, intlTag } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Динамика шести доменов (0–100) по времени: точки оценок и занятий.
 *
 * Палитра доменов (войлочные тона из lib/domains.ts) не проходит проверку различимости для дальтоников
 * (dataviz validate_palette: олива ↔ терракота ΔE 0,7 при дейтеранопии), поэтому цвет никогда не работает один:
 * у каждого домена своя форма маркера (и в легенде), легенда подписана, подсказка перечисляет все домены
 * со значениями, рядом — таблица с теми же данными. Наведение/нажатие на домен в легенде выделяет его линию.
 */

export interface DynamicsDomain {
  code: DomainCode;
  short: string;
  color: string;
}

export interface DynamicsChartPoint {
  id: string;
  at: string;
  kind: "assessment" | "reassessment" | "lesson";
  levels: Record<DomainCode, number>;
  avgQ: number | null;
}

type Shape = "circle" | "square" | "triangle" | "diamond" | "cross" | "star";

/** Форма маркера домена — вторичный канал, независимый от цвета. */
export const DOMAIN_SHAPES: Record<DomainCode, Shape> = {
  MOT: "circle",
  CRS: "square",
  FIN: "triangle",
  ATT: "diamond",
  MEM: "cross",
  REG: "star",
};

type Row = { t: number; kind: DynamicsChartPoint["kind"]; avgQ: number | null } & Record<DomainCode, number>;


export function DomainSymbol({ code, color, size = 22 }: { code: DomainCode; color: string; size?: number }) {
  return (
    <svg width={size} height={12} viewBox={`0 0 ${size} 12`} aria-hidden className="shrink-0">
      <line x1={1} y1={6} x2={size - 1} y2={6} stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Symbols cx={size / 2} cy={6} type={DOMAIN_SHAPES[code]} size={52} fill={color} stroke="#ffffff" strokeWidth={1.5} />
    </svg>
  );
}

export function DomainDynamicsChart({
  points,
  domains,
  range,
  caption,
}: {
  points: DynamicsChartPoint[];
  domains: DynamicsDomain[];
  /** Диапазон оси уровней (levelRange) — общий со спарклайнами. */
  range: { lo: number; hi: number; ticks: number[] };
  caption?: string;
}) {
  const t = useTranslations("lesson.dynamics");
  const locale = useLocale();
  // Подписи оси «8 дек.» / «8 жел.» / «8 Dec» и даты в подсказке — на языке интерфейса, по времени Казахстана.
  const tickFmt = dateFormatter(locale, { day: "numeric", month: "short" });
  const longFmt = dateFormatter(locale, { day: "numeric", month: "long" });
  const fmtDecimal = (x: number) => formatNumber(x, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const [focus, setFocus] = useState<DomainCode | null>(null);
  const [hover, setHover] = useState<DomainCode | null>(null);
  const emphasized = hover ?? focus;

  const data: Row[] = points.map((p) => ({ t: Date.parse(p.at), kind: p.kind, avgQ: p.avgQ, ...p.levels }));
  const assessments = data.filter((r) => r.kind !== "lesson").map((r) => r.t);
  const ticks = data.map((r) => r.t);
  const tMin = Math.min(...ticks);
  const tMax = Math.max(...ticks);
  // Подпись «оценка» справа от линии у правого края не помещается и обрезается («оце») — там она слева от линии.
  const labelPosition = (ts: number) =>
    tMax > tMin && (ts - tMin) / (tMax - tMin) > 0.5 ? ("insideTopRight" as const) : ("insideTopLeft" as const);

  const kindLabel = (kind: Row["kind"]) =>
    kind === "lesson" ? t("chart.lesson") : kind === "reassessment" ? t("chart.reassessment") : t("chart.assessment");

  function renderTooltip(props: TooltipContentProps) {
    const row = props.payload?.[0]?.payload as Row | undefined;
    if (!props.active || !row) return null;
    const sorted = [...domains].sort((a, b) => row[b.code] - row[a.code]);
    return (
      <div className="min-w-44 rounded-xl border bg-card px-3 py-2.5 text-sm shadow-lg">
        <p className="font-semibold">
          {longFmt.format(row.t)} · {kindLabel(row.kind)}
        </p>
        {row.avgQ !== null && (
          <p className="text-xs text-muted-foreground">{t("chart.avgQ", { value: fmtDecimal(row.avgQ) })}</p>
        )}
        <ul className="mt-2 space-y-1">
          {sorted.map((d) => (
            <li key={d.code} className={cn("flex items-center gap-2", emphasized && emphasized !== d.code && "opacity-50")}>
              <DomainSymbol code={d.code} color={d.color} size={18} />
              <span className="w-7 text-right font-semibold tabular-nums">{row[d.code]}</span>
              <span className="text-muted-foreground">{d.short}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <figure className="space-y-3">
      <div role="group" aria-label={t("chart.legend")} className="flex flex-wrap gap-1.5">
        <button
          type="button"
          aria-pressed={focus === null}
          onClick={() => setFocus(null)}
          className={cn(
            "inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-3 focus-visible:outline-ring",
            focus === null ? "border-foreground/30 bg-secondary" : "hover:bg-secondary/70",
          )}
        >
          {t("chart.all")}
        </button>
        {domains.map((d) => (
          <button
            key={d.code}
            type="button"
            aria-pressed={focus === d.code}
            onClick={() => setFocus((f) => (f === d.code ? null : d.code))}
            onMouseEnter={() => setHover(d.code)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(d.code)}
            onBlur={() => setHover(null)}
            className={cn(
              "inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-3 focus-visible:outline-ring",
              focus === d.code ? "border-foreground/40 bg-secondary" : "hover:bg-secondary/70",
              emphasized && emphasized !== d.code && "text-muted-foreground",
            )}
          >
            <DomainSymbol code={d.code} color={d.color} />
            {d.short}
          </button>
        ))}
      </div>

      <div className="h-72 w-full sm:h-80" role="img" aria-label={t("chart.ariaLabel")}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 320 }}>
          <LineChart data={data} margin={{ top: 18, right: 12, bottom: 4, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={["dataMin", "dataMax"]}
              ticks={ticks}
              interval="preserveStartEnd"
              minTickGap={14}
              padding={{ left: 14, right: 14 }}
              tickFormatter={(v: number) => tickFmt.format(v)}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: "var(--input)" }}
            />
            <YAxis
              domain={[range.lo, range.hi]}
              ticks={range.ticks}
              allowDataOverflow
              width={34}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              tickLine={false}
              axisLine={false}
            />
            {assessments.map((ts) => (
              <ReferenceLine
                key={ts}
                x={ts}
                stroke="var(--input)"
                strokeWidth={1}
                label={{
                  value: t("chart.assessment").toLocaleLowerCase(intlTag(locale)),
                  position: labelPosition(ts),
                  fill: "var(--muted-foreground)",
                  fontSize: 11,
                }}
              />
            ))}
            <Tooltip
              content={renderTooltip}
              cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1, strokeOpacity: 0.5 }}
              isAnimationActive={false}
            />
            {domains.map((d) => {
              const dim = emphasized !== null && emphasized !== d.code;
              return (
                <Line
                  key={d.code}
                  type="linear"
                  dataKey={d.code}
                  name={d.short}
                  stroke={d.color}
                  strokeWidth={emphasized === d.code ? 3 : 2}
                  strokeOpacity={dim ? 0.15 : 1}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  dot={{
                    symbol: DOMAIN_SHAPES[d.code],
                    r: 5.5,
                    fill: d.color,
                    stroke: "#ffffff",
                    strokeWidth: 2,
                    fillOpacity: dim ? 0.15 : 1,
                    strokeOpacity: dim ? 0.15 : 1,
                  }}
                  activeDot={{ symbol: DOMAIN_SHAPES[d.code], r: 7, fill: d.color, stroke: "#ffffff", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {caption && <figcaption className="text-xs text-muted-foreground">{caption}</figcaption>}
    </figure>
  );
}
