import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { DOMAIN_CODES, domainName, type DomainCode, type DomainLevels } from "@nuks/engine";
import { toLang } from "@/components/lesson/format";
import { DOMAIN_COLORS } from "@/lib/domains";
import { cn } from "@/lib/utils";

function Bar({ value, code, className }: { value: number; code: DomainCode; className?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-muted", className)} aria-hidden>
      {/* 4 px скругление у конца полосы, минимальная видимая длина — чтобы ноль не путался с «нет данных» */}
      <div className="h-full rounded-full" style={{ width: `${Math.max(v, 2)}%`, backgroundColor: DOMAIN_COLORS[code] }} />
    </div>
  );
}

/** Компактные полосы 6 доменов для карточки ребёнка: 2 колонки × 3 строки, короткие названия. */
export function DomainMiniBars({ levels, className }: { levels: DomainLevels; className?: string }) {
  const t = useTranslations("cabinet");
  const lang = toLang(useLocale());
  return (
    <ul className={cn("grid grid-cols-2 gap-x-4 gap-y-2", className)} aria-label={t("domains.listLabel")}>
      {DOMAIN_CODES.map((d) => (
        <li key={d} className="min-w-0">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="truncate text-muted-foreground">{domainName(d, lang, true)}</span>
            <span className="font-semibold tabular-nums">{levels[d]}</span>
          </div>
          <Bar value={levels[d]} code={d} className="mt-1" />
        </li>
      ))}
    </ul>
  );
}

/** Изменение уровня: «+12», «−3», «0» — с иконкой и текстом для скринридера. */
export function LevelDelta({ delta, className }: { delta: number; className?: string }) {
  const t = useTranslations("cabinet");
  const Icon = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus;
  const text = delta > 0 ? `+${delta}` : delta < 0 ? `−${Math.abs(delta)}` : "0";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
        delta > 0 ? "bg-success-soft text-foreground" : delta < 0 ? "bg-warning-soft text-foreground" : "bg-muted text-muted-foreground",
        className,
      )}
    >
      <Icon
        className={cn("size-3.5", delta > 0 ? "text-success" : delta < 0 ? "text-warning" : "text-muted-foreground")}
        aria-hidden
      />
      {text}
      <span className="sr-only"> {t("domains.sinceFirst")}</span>
    </span>
  );
}

/** Полные полосы цифрового профиля: уровень 0–100, изменение с первичной оценки, приоритеты. */
export function DomainLevelBars({
  levels,
  baseline,
  priorities = [],
}: {
  levels: DomainLevels;
  baseline?: DomainLevels | null;
  priorities?: DomainCode[];
}) {
  const t = useTranslations("cabinet");
  const lang = toLang(useLocale());
  return (
    <ul className="space-y-4">
      {DOMAIN_CODES.map((d) => {
        const isPriority = priorities.includes(d);
        return (
          <li key={d}>
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0 flex-1 text-sm leading-snug font-medium" title={domainName(d, lang)}>
                <span
                  className="mr-2 inline-block size-2.5 rounded-full align-[0.05em]"
                  style={{ backgroundColor: DOMAIN_COLORS[d] }}
                  aria-hidden
                />
                {domainName(d, lang, true)}
                {isPriority && (
                  <span className="ml-2 inline-block rounded-full bg-peach px-2 py-0.5 align-[0.1em] text-[11px] font-semibold tracking-wide text-ink uppercase">
                    {t("domains.priority")}
                  </span>
                )}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="text-sm tabular-nums">
                  <span className="text-base font-semibold">{levels[d]}</span>
                  <span className="text-muted-foreground">/100</span>
                </span>
                {baseline && <LevelDelta delta={levels[d] - baseline[d]} />}
              </span>
            </div>
            <Bar value={levels[d]} code={d} className="mt-2 h-2" />
          </li>
        );
      })}
    </ul>
  );
}
