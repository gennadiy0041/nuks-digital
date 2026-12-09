import Link from "next/link";
import { FileDown, Footprints, Leaf, MessageCircleHeart, PauseCircle, Sprout, Sun } from "lucide-react";
import { toLang } from "@/components/lesson/format";
import { getParentT } from "@/components/parent/intl";
import { PARENT_PERIODS } from "@/components/parent/rules";
import { Bullets, ParentSection, ParentSubsection, type HeadingBase } from "@/components/parent/section";
import { CoachImage } from "@/components/coach-image";
import { getAppLocale } from "@/i18n/locale";
import { coachForExercise } from "@/lib/coaches";
import type { ParentReport } from "@/lib/dal/reports";
import { domainBetterItem, domainWorkingItem } from "@/lib/domains";
import { formatDate } from "@/lib/format";
import { reportPdfHref } from "@/lib/pdf/params";
import { cn } from "@/lib/utils";

/**
 * «Как дела»: отчёт простым языком (lib/dal/reports.ts → buildParentReport) — без процентов, уровней и терминов.
 * Период 30 / 90 дней / всё время; «Скачать PDF» — /api/reports/<id>?audience=parent&period=<p>&lang=<язык страницы>.
 */
export async function ReportCard({
  report,
  childId,
  basePath,
  base,
  preview,
  now,
}: {
  report: ParentReport;
  childId: string;
  /** Адрес страницы для ссылок периода (?period=). */
  basePath: string;
  base: HeadingBase;
  preview: boolean;
  now: Date;
}) {
  const [t, locale] = await Promise.all([getParentT("view.report"), getAppLocale()]);
  const lang = toLang(locale);
  const sub = (base + 1) as 3 | 4;
  const period = String(report.period);
  const to = formatDate(report.to, { locale, now });
  const range = report.from ? t("range", { from: formatDate(report.from, { locale, now }), to }) : t("allRange", { to });
  const neverStarted = report.totalLessons === 0;
  // Пока упражнения не проверены авторами методики, родителю об этом говорится прямо — один раз.
  const demoNote =
    (!neverStarted && report.exercises.some((e) => e.demo)) || report.stops.some((s) => s.demo) ? t("demoExercises") : null;
  const pdfHref = reportPdfHref(childId, "parent", report.period, locale);

  return (
    <ParentSection id="report" icon={MessageCircleHeart} title={t("title")} base={base}>
      <p className="text-muted-foreground">{t("subtitle", { range })}</p>

      <div className="mt-4 flex flex-col gap-3 @xl:flex-row @xl:items-center @xl:justify-between">
        <nav aria-label={t("periodLabel")}>
          <ul className="grid grid-cols-3 gap-1 rounded-2xl bg-secondary/70 p-1 @xl:inline-grid">
            {PARENT_PERIODS.map((p) => {
              const active = p === period;
              return (
                <li key={p}>
                  <Link
                    href={`${basePath}?period=${p}#report`}
                    scroll={false}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center justify-center rounded-xl px-3.5 text-center text-sm font-medium whitespace-nowrap transition-colors",
                      active ? "bg-card font-semibold text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t(`periods.${p}`)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {preview ? (
          <span className="inline-flex min-h-11 cursor-not-allowed items-center justify-center gap-2 rounded-xl border bg-background px-4 text-sm font-semibold text-muted-foreground">
            <FileDown className="size-5" aria-hidden />
            {t("pdf")}
          </span>
        ) : (
          <a
            href={pdfHref}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border bg-background px-4 text-sm font-semibold shadow-xs transition-colors hover:bg-secondary"
          >
            <FileDown className="size-5 text-primary" aria-hidden />
            {t("pdf")}
          </a>
        )}
      </div>

      <div className="mt-6 space-y-6 text-base">
        <ParentSubsection icon={Footprints} title={t("did.title")} level={sub}>
          {neverStarted ? (
            <p>{t("notStarted")}</p>
          ) : (
            <>
              <p>{t("did.lessons", { count: report.lessonsCount })}</p>
              {report.exercises.length > 0 && (
                <>
                  <p className="text-muted-foreground">{t("did.exercises")}</p>
                  <ul className="flex flex-wrap gap-2">
                    {report.exercises.map((ex) => {
                      const c = coachForExercise(ex.id);
                      return (
                        <li key={ex.id} className="flex items-center gap-2 rounded-full border bg-background py-1 pr-3.5 pl-1 text-sm">
                          <span className="size-7 shrink-0 overflow-hidden rounded-full" style={{ backgroundColor: c.soft }}>
                            <CoachImage coach={c.key} variant="avatar" sizes="28px" alt="" />
                          </span>
                          {ex.name}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </>
          )}
        </ParentSubsection>

        <ParentSubsection icon={Sun} title={t("better.title")} level={sub}>
          {report.better.length > 0 ? (
            <>
              <p className="text-muted-foreground">{t("better.note")}</p>
              <Bullets items={report.better.map((d) => domainBetterItem(d, lang))} />
            </>
          ) : (
            <p>{neverStarted ? t("better.notYet") : t("better.empty")}</p>
          )}
        </ParentSubsection>

        {report.working.length > 0 && (
          <ParentSubsection icon={Sprout} title={neverStarted ? t("working.titleStart") : t("working.title")} level={sub}>
            <Bullets items={report.working.map((d) => domainWorkingItem(d, lang, neverStarted))} />
          </ParentSubsection>
        )}

        {report.stops.length > 0 && (
          <ParentSubsection icon={PauseCircle} title={t("pauses.title")} level={sub}>
            <Bullets
              items={report.stops.map((s) =>
                t("pauses.item", { exercise: s.exercise, reason: t(`pauses.reasons.${s.reason}`) }),
              )}
            />
            <p className="text-muted-foreground">{t("pauses.note")}</p>
          </ParentSubsection>
        )}

        {demoNote && <p className="text-sm text-muted-foreground">{demoNote}</p>}
      </div>

      <footer className="mt-6 space-y-4 border-t pt-5 text-sm">
        <dl className="grid gap-3 @lg:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">{t("footer.specialist")}</dt>
            <dd className="font-medium">
              {report.specialist ? report.specialist.name : "—"}
              {report.specialist?.title && <span className="block font-normal">{report.specialist.title}</span>}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("footer.center")}</dt>
            <dd className="font-medium">{report.centerName}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("footer.date")}</dt>
            <dd className="font-medium">{to}</dd>
          </div>
        </dl>
        <p className="flex gap-2 rounded-2xl bg-secondary/70 p-4 leading-snug">
          <Leaf className="mt-0.5 size-4 shrink-0 text-olive" aria-hidden />
          {t("disclaimer")}
        </p>
      </footer>
    </ParentSection>
  );
}
