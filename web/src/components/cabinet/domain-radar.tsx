"use client";

import { useLocale, useTranslations } from "next-intl";
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart } from "recharts";
import { DOMAIN_CODES, domainName, type DomainLevels } from "@nuks/engine";
import { toLang } from "@/components/lesson/format";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

const LINE = 13;

/** Подпись оси: длинные названия — в две строки, сверху/снизу/сбоку без обрезки. */
function AngleTick(props: {
  x?: number | string;
  y?: number | string;
  textAnchor?: string;
  payload?: { value?: unknown; coordinate?: number };
}) {
  const x = Number(props.x ?? 0);
  const y = Number(props.y ?? 0);
  const words = String(props.payload?.value ?? "").split(" ");
  const lines = words.length > 1 ? [words.slice(0, -1).join(" "), words[words.length - 1]!] : words;
  const angle = ((props.payload?.coordinate ?? 0) * Math.PI) / 180;
  const sin = Math.sin(angle);
  // сверху — строки растут вверх, снизу — вниз, сбоку — по центру
  const first = sin > 0.5 ? -(lines.length - 1) * LINE - 2 : sin < -0.5 ? 10 : -((lines.length - 1) * LINE) / 2 + 4;
  const anchor = (props.textAnchor as "start" | "middle" | "end" | undefined) ?? "middle";
  return (
    <text x={x} y={y} textAnchor={anchor} fill="var(--muted-foreground)" fontSize={11.5}>
      {lines.map((line, i) => (
        <tspan key={i} x={x} dy={i === 0 ? first : LINE}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

/**
 * Радар цифрового профиля: сейчас (сплошная линия, заливка) и первичная оценка (пунктир).
 * Дополняет полосы с числами (они — доступное представление), поэтому сам график — role="img" с подписью.
 */
export function DomainRadar({ levels, baseline }: { levels: DomainLevels; baseline?: DomainLevels | null }) {
  const t = useTranslations("cabinet");
  const lang = toLang(useLocale());
  const data = DOMAIN_CODES.map((d) => ({
    domain: domainName(d, lang, true),
    current: levels[d],
    ...(baseline ? { first: baseline[d] } : {}),
  }));
  const config = {
    current: { label: t("profile.radarNow"), color: "var(--denim)" },
    first: { label: t("profile.radarFirst"), color: "var(--muted-foreground)" },
  } satisfies ChartConfig;
  const summary = DOMAIN_CODES.map((d) => `${domainName(d, lang, true)} ${levels[d]}`).join(", ");

  return (
    <figure className="w-full">
      <div role="img" aria-label={t("profile.radarAria", { summary })}>
        <ChartContainer config={config} className="mx-auto aspect-[6/5] w-full max-w-[380px]">
          {/* Поворот на 60°: длинные «Саморегуляция» и «Мелкая моторика» — сверху и снизу, где хватает места */}
          <RadarChart
            data={data}
            startAngle={30}
            endAngle={-330}
            outerRadius="80%"
            margin={{ top: 22, right: 56, bottom: 26, left: 56 }}
            accessibilityLayer={false}
          >
            <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="line" />} />
            <PolarGrid stroke="var(--border)" />
            <PolarAngleAxis dataKey="domain" tick={(p: object) => <AngleTick {...p} />} />
            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} tickCount={5} />
            {baseline && (
              <Radar
                dataKey="first"
                stroke="var(--color-first)"
                strokeWidth={2}
                strokeDasharray="5 4"
                fill="none"
                isAnimationActive={false}
              />
            )}
            <Radar
              dataKey="current"
              stroke="var(--color-current)"
              strokeWidth={2}
              fill="var(--color-current)"
              fillOpacity={0.16}
              dot={{ r: 3, fill: "var(--color-current)", strokeWidth: 0 }}
              isAnimationActive={false}
            />
          </RadarChart>
        </ChartContainer>
      </div>
      <figcaption className="mt-1 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-5 rounded-full bg-denim" aria-hidden />
          {t("profile.radarNow")}
        </span>
        {baseline && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 border-t-2 border-dashed border-muted-foreground" aria-hidden />
            {t("profile.radarFirst")}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
