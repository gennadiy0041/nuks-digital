import { getTranslations } from "next-intl/server";
import { ChevronDown, Database, Gauge, ListChecks, Lock, ShieldCheck, Target } from "lucide-react";
import type { DomainCode } from "@nuks/engine";
import { DemoContentBadge } from "@/components/ai-badge";
import { formatDecimal, Section } from "@/components/lesson/bits";
import { getAppLocale } from "@/i18n/locale";
import { DOMAIN_COLORS } from "@/lib/domains";
import { formatPercent, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

/* ───────────────────────── 5 стадий AI-модуля ───────────────────────── */

export interface StagesView {
  assessments: number;
  sessions: number;
  results: number;
  excluded: number;
  total: number;
  excludedNames: string[];
  priorities: { code: DomainCode; name: string; level: number }[];
  avg: number;
  target: number;
  count: number;
  minutes: number;
  limit: number;
  fatigue: boolean;
}

function StageCard({
  n,
  icon: Icon,
  title,
  value,
  hint,
  children,
  warn = false,
}: {
  n: number;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: string;
  value: React.ReactNode;
  hint: string;
  children?: React.ReactNode;
  warn?: boolean;
}) {
  return (
    <li className={cn("flex flex-col gap-2 rounded-2xl border bg-card p-4", warn && "border-destructive/40")}>
      <div className="flex items-center gap-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ai text-xs font-bold text-white tabular-nums">
          {n}
        </span>
        <span className="text-sm font-semibold text-muted-foreground">{title}</span>
        <Icon className="ml-auto size-4 text-ai" aria-hidden />
      </div>
      <p className="text-base leading-snug font-semibold">{value}</p>
      <p className="text-sm leading-snug text-muted-foreground">{hint}</p>
      {children}
    </li>
  );
}

export async function PlanStages({ stages }: { stages: StagesView }) {
  const t = await getTranslations("lesson.plan.stages");
  return (
    <section data-tour="plan-stages" aria-labelledby="plan-stages-title" className="space-y-3">
      <div className="space-y-1">
        <h3 id="plan-stages-title" className="font-display text-lg font-bold tracking-tight sm:text-xl">
          {t("title")}
        </h3>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StageCard
          n={1}
          icon={Database}
          title={t("data.title")}
          value={t("data.value", { assessments: stages.assessments, sessions: stages.sessions })}
          hint={t("data.hint", { results: stages.results })}
        />
        <StageCard
          n={2}
          icon={ShieldCheck}
          title={t("safety.title")}
          value={t("safety.value", { excluded: stages.excluded, total: stages.total })}
          hint={t("safety.hint")}
        >
          {stages.excludedNames.length > 0 && (
            <ul className="space-y-0.5 text-sm text-foreground/80">
              {stages.excludedNames.map((name) => (
                <li key={name} className="flex gap-1.5">
                  <span aria-hidden>·</span>
                  <span>{name}</span>
                </li>
              ))}
            </ul>
          )}
        </StageCard>
        <StageCard
          n={3}
          icon={Target}
          title={t("needs.title")}
          value={
            <span className="flex flex-col gap-1">
              {stages.priorities.map((p) => (
                <span key={p.code} className="flex items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: DOMAIN_COLORS[p.code] }} aria-hidden />
                  <span>{p.name}</span>
                  <span className="ml-auto tabular-nums">{p.level}</span>
                </span>
              ))}
            </span>
          }
          hint={t("needs.hint", { avg: stages.avg })}
        />
        <StageCard
          n={4}
          icon={Gauge}
          title={t("difficulty.title")}
          value={t("difficulty.value", { target: formatPercent(stages.target) })}
          hint={t("difficulty.hint")}
        />
        <StageCard
          n={5}
          icon={ListChecks}
          title={t("plan.title")}
          value={t("plan.value", { count: stages.count, minutes: stages.minutes })}
          hint={stages.fatigue ? t("plan.hintFatigue", { limit: stages.limit }) : t("plan.hint", { limit: stages.limit })}
          warn={stages.minutes > stages.limit}
        />
      </ol>
    </section>
  );
}

/* ───────────────────────── Исключено системой ───────────────────────── */

export interface ExcludedView {
  exerciseId: string;
  name: string;
  reasons: string[];
  manual: boolean;
}

export async function PlanExcluded({ items, manualText }: { items: ExcludedView[]; manualText: string }) {
  const t = await getTranslations("lesson.plan.excluded");
  return (
    <Section data-tour="plan-excluded" title={t("title")} subtitle={t("subtitle")} headingLevel={3}>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((ex) =>
            ex.manual ? (
              <li key={ex.exerciseId} className="rounded-2xl border border-dashed bg-muted/60 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Lock className="size-4 text-muted-foreground" aria-hidden />
                  <span className="font-semibold">{ex.name}</span>
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold">{t("locked")}</span>
                </div>
                <p className="mt-2 text-sm leading-snug text-muted-foreground">{manualText}</p>
              </li>
            ) : (
              <li key={ex.exerciseId} className="rounded-2xl border p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{ex.name}</span>
                  <DemoContentBadge />
                </div>
                <ul className="mt-2 space-y-1 text-sm leading-snug">
                  {ex.reasons.map((r, i) => (
                    <li key={i} className="flex gap-2">
                      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ai" aria-hidden />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ),
          )}
        </ul>
      )}
    </Section>
  );
}

/* ───────────────────────── Полный рейтинг кандидатов ───────────────────────── */

export interface CandidateRow {
  exerciseId: string;
  name: string;
  p: number;
  needFit: number;
  diffFit: number;
  variety: number;
  eng: number;
  score: number;
  inPlan: boolean;
}

export async function PlanCandidates({
  rows,
  weights,
}: {
  rows: CandidateRow[];
  weights: { need: number; diff: number; var: number; eng: number };
}) {
  const [t, locale] = await Promise.all([getTranslations("lesson.plan.candidates"), getAppLocale()]);
  const num = (x: number) => formatDecimal(x, 2, locale);
  return (
    <section className="rounded-2xl border bg-card shadow-xs">
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-6 [&::-webkit-details-marker]:hidden">
          <h3 className="font-display text-lg font-bold tracking-tight sm:text-xl">{t("title")}</h3>
          <ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="space-y-3 px-4 pb-4 sm:px-6 sm:pb-6">
          <p className="text-sm text-muted-foreground">
            {t("subtitle", {
              need: num(weights.need),
              diff: num(weights.diff),
              variety: num(weights.var),
              eng: num(weights.eng),
            })}
          </p>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-secondary/60 text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    #
                  </th>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    {t("exercise")}
                  </th>
                  {(["p", "need", "diff", "variety", "eng", "score"] as const).map((k) => (
                    <th key={k} scope="col" className="px-3 py-2 text-right font-semibold">
                      {t(k)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.exerciseId} className={cn("border-t", r.inPlan && "bg-ai-soft/60")}>
                    <td className="px-3 py-2 text-muted-foreground tabular-nums">{i + 1}</td>
                    <th scope="row" className="px-3 py-2 text-left font-medium">
                      {r.name}
                      {r.inPlan && (
                        <span className="ml-2 rounded-full bg-ai px-1.5 py-0.5 text-[11px] font-semibold text-white">
                          {t("inPlan")}
                        </span>
                      )}
                    </th>
                    <td className="px-3 py-2 text-right tabular-nums">{formatPercent(r.p)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{num(r.needFit)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{num(r.diffFit)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{num(r.variety)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{num(r.eng)}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{num(r.score)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </details>
    </section>
  );
}

/* ───────────────────────── Решения специалиста ───────────────────────── */

export interface DecisionView {
  id: string;
  type: "accept" | "replace" | "remove" | "restore" | "reset";
  from: string | null;
  to: string | null;
  at: Date;
}

export async function PlanDecisions({ decisions }: { decisions: DecisionView[] }) {
  const [t, locale] = await Promise.all([getTranslations("lesson.plan.decisions"), getAppLocale()]);
  if (decisions.length === 0) return null;
  return (
    <Section title={t("title")} headingLevel={3}>
      <ol className="space-y-1.5 text-sm">
        {decisions.map((d) => (
          <li key={d.id} className="flex gap-3">
            <span className="w-12 shrink-0 text-muted-foreground tabular-nums">{formatTime(d.at, locale)}</span>
            <span>
              {d.type === "reset"
                ? t("reset")
                : t(d.type, { from: d.from ?? "—", to: d.to ?? "—" })}
            </span>
          </li>
        ))}
      </ol>
    </Section>
  );
}
