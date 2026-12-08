"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { GitMerge, Info, Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  CHECKLIST,
  DOMAIN_CODES,
  SCORE_LABELS,
  domainName,
  levelFromTheta,
  thetaFromLevel,
  type DomainCode,
  type Score03,
} from "@nuks/engine";
import { saveAssessmentAction } from "@/app/app/children/[id]/assessment/actions";
import { DemoBadge } from "@/components/cabinet/demo-badge";
import { toLang } from "@/components/lesson/format";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { DOMAIN_COLORS } from "@/lib/domains";
import { cn } from "@/lib/utils";

const SCORES: Score03[] = [0, 1, 2, 3];
const TOTAL = CHECKLIST.length;
const BY_DOMAIN = DOMAIN_CODES.map((d) => ({ domain: d, items: CHECKLIST.filter((i) => i.domain === d) }));

type Scores = Partial<Record<string, Score03>>;

/** Уровень домена по оценке (§3): round(сумма / (пунктов·3) · 100); null, пока домен заполнен не полностью. */
function domainLevel(scores: Scores, d: DomainCode): number | null {
  const items = CHECKLIST.filter((i) => i.domain === d);
  let sum = 0;
  for (const item of items) {
    const v = scores[item.id];
    if (v === undefined) return null;
    sum += v;
  }
  return Math.round((sum / (items.length * 3)) * 100);
}

export function AssessmentForm({
  childId,
  kind,
  theta,
  currentLevels,
  lastAssessmentText,
}: {
  childId: string;
  kind: "initial" | "repeat";
  theta: Record<DomainCode, number> | null;
  currentLevels: Record<DomainCode, number> | null;
  lastAssessmentText: string | null;
}) {
  const t = useTranslations("cabinet");
  const lang = toLang(useLocale());
  const router = useRouter();
  const [scores, setScores] = useState<Scores>({});
  const [pending, startTransition] = useTransition();

  const filled = CHECKLIST.filter((i) => scores[i.id] !== undefined).length;
  const complete = filled === TOTAL;
  const repeat = kind === "repeat" && !!theta;

  const preview = useMemo(
    () =>
      DOMAIN_CODES.map((d) => {
        const level = domainLevel(scores, d);
        const merged = level !== null && theta ? levelFromTheta((theta[d] + thetaFromLevel(level)) / 2) : null;
        return { d, level, merged, now: currentLevels?.[d] ?? null };
      }),
    [scores, theta, currentLevels],
  );

  function setScore(id: string, value: Score03) {
    setScores((s) => ({ ...s, [id]: value }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!complete || pending) return;
    startTransition(async () => {
      const payload: Record<string, number> = {};
      for (const item of CHECKLIST) payload[item.id] = scores[item.id] as number;
      const res = await saveAssessmentAction(childId, payload);
      if (res.ok) {
        toast.success(res.kind === "initial" ? t("assessment.savedInitial") : t("assessment.saved"));
        router.push(`/app/children/${childId}`);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <form onSubmit={submit} data-tour="assessment-form" className="space-y-6" noValidate>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-xl font-bold tracking-tight sm:text-2xl">
            {kind === "initial" ? t("assessment.initialTitle") : t("assessment.repeatTitle")}
          </h2>
          <DemoBadge />
        </div>
        <p className="flex items-start gap-2.5 rounded-xl border bg-card px-4 py-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-denim" aria-hidden />
          <span>
            <span className="font-semibold">{t("assessment.note")}</span> {t("assessment.intro")}
            {lastAssessmentText && <span className="text-muted-foreground"> {lastAssessmentText}</span>}
          </span>
        </p>
        {repeat && (
          <div className="flex items-start gap-3 rounded-xl bg-ai-soft px-4 py-3 text-sm text-ai">
            <GitMerge className="mt-0.5 size-5 shrink-0" aria-hidden />
            <div>
              <p className="font-semibold">{t("assessment.mergeTitle")}</p>
              <p className="mt-0.5">{t("assessment.mergeText")}</p>
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <div className="space-y-5">
          {BY_DOMAIN.map(({ domain, items }) => {
            const level = domainLevel(scores, domain);
            const domainFilled = items.filter((i) => scores[i.id] !== undefined).length;
            return (
              <section key={domain} aria-labelledby={`dom-${domain}`} className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 id={`dom-${domain}`} className="text-base leading-snug font-semibold sm:text-lg">
                    <span
                      className="mr-2 inline-block size-3 rounded-full align-[0.05em]"
                      style={{ backgroundColor: DOMAIN_COLORS[domain] }}
                      aria-hidden
                    />
                    {domainName(domain, lang)}
                  </h3>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums",
                      level !== null ? "bg-success-soft text-foreground" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {level !== null
                      ? t("assessment.domainLevel", { value: level })
                      : t("assessment.domainPending", { filled: domainFilled, total: items.length })}
                  </span>
                </div>

                <div className="mt-4 space-y-4">
                  {items.map((item) => (
                    <fieldset key={item.id} className="min-w-0">
                      <legend className="mb-2.5 text-[15px] leading-snug font-medium">
                        <span className="mr-1.5 align-[0.1em] text-xs font-semibold text-muted-foreground">{item.id}</span>
                        {(lang !== "ru" && item.i18n?.[lang]) || item.text}
                      </legend>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {SCORES.map((score) => {
                          const checked = scores[item.id] === score;
                          return (
                            <label
                              key={score}
                              data-testid={`assess-${item.id}-${score}`}
                              className={cn(
                                "relative flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 px-2 py-2 text-center transition-colors select-none",
                                "has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-offset-2",
                                checked
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background hover:border-primary/50 hover:bg-peach-soft/60",
                              )}
                            >
                              <input
                                type="radio"
                                name={item.id}
                                value={score}
                                checked={checked}
                                onChange={() => setScore(item.id, score)}
                                className="sr-only"
                              />
                              <span className="font-display text-xl leading-none font-bold">{score}</span>
                              <span className={cn("text-xs leading-tight", checked ? "" : "text-muted-foreground")}>
                                {(lang !== "ru" && SCORE_LABELS.i18n[lang][score]) || SCORE_LABELS[score]}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        <aside aria-labelledby="preview-title" className="rounded-2xl border bg-card p-5 shadow-sm lg:sticky lg:top-6">
          <h3 id="preview-title" className="text-lg font-semibold">
            {t("assessment.previewTitle")}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {repeat ? t("assessment.previewMergedText") : t("assessment.previewText")}
          </p>
          <ul className="mt-4 space-y-3.5">
            {preview.map(({ d, level, merged, now }) => (
              <li key={d}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium">{domainName(d, lang, true)}</span>
                  <span className="tabular-nums">
                    {level !== null ? <span className="font-semibold">{level}</span> : <span className="text-muted-foreground">—</span>}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <div
                    className="h-full rounded-full transition-[width]"
                    style={{ width: `${level ?? 0}%`, backgroundColor: DOMAIN_COLORS[d] }}
                  />
                </div>
                {repeat && now !== null && (
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    {t("assessment.now")} {now}
                    {merged !== null && (
                      <>
                        {" → "}
                        {t("assessment.after")} <span className="font-semibold text-foreground">{merged}</span>
                      </>
                    )}
                  </p>
                )}
              </li>
            ))}
          </ul>
          {filled === 0 && <p className="mt-4 text-xs text-muted-foreground">{t("assessment.previewEmpty")}</p>}
        </aside>
      </div>

      <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.75rem)] z-20 lg:bottom-4">
        <div className="flex flex-col gap-3 rounded-2xl border bg-card/95 p-4 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:gap-5">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold" aria-live="polite">
              {complete ? t("assessment.progressDone", { total: TOTAL }) : t("assessment.progress", { count: filled, total: TOTAL })}
            </p>
            <Progress
              value={(filled / TOTAL) * 100}
              className="mt-2 h-2 bg-muted"
              aria-label={t("assessment.progress", { count: filled, total: TOTAL })}
            />
            {!complete && <p className="mt-1.5 text-xs text-muted-foreground">{t("assessment.saveHint", { total: TOTAL })}</p>}
          </div>
          <Button
            type="submit"
            data-testid="assessment-save"
            disabled={!complete || pending}
            className="h-12 rounded-xl px-6 text-base"
          >
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {pending ? t("assessment.saving") : t("assessment.save")}
          </Button>
        </div>
      </div>
    </form>
  );
}
