import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Download, FileChartColumn, Footprints, Home, Leaf, PauseCircle, Sprout, Sun } from "lucide-react";
import { DEMO_DATA_NOTE } from "@nuks/engine";
import { CoachImage } from "@/components/coach-image";
import { toLang } from "@/components/lesson/format";
import { Notice } from "@/components/lesson/notice";
import { PrintButton } from "@/components/lesson/print-button";
import { Button } from "@/components/ui/button";
import { TIME_ZONE } from "@/i18n/config";
import { requireAuth } from "@/lib/auth/context";
import { COACHES, coachForExercise, isCoachKey } from "@/lib/coaches";
import { logChildView } from "@/lib/dal/lessons";
import { getParentReport, parseReportPeriod, REPORT_PERIODS, type ReportPeriod } from "@/lib/dal/reports";
import { DOMAIN_PARENT_TEXT } from "@/lib/domains";
import { pdfTranslator } from "@/lib/pdf/messages";
import { reportPdfHref, resolvePdfLocale } from "@/lib/pdf/params";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lesson.report");
  return { title: t("title") };
}

const dateFmt = new Intl.DateTimeFormat("ru-RU", { timeZone: TIME_ZONE, day: "numeric", month: "long", year: "numeric" });

/**
 * Печать: скрывается всё, кроме отчёта и его предков (:has), у предков снимаются отступы и рамки.
 * Так не трогаем общий макет кабинета и не получаем пустых страниц.
 */
const PRINT_CSS = `
@media print {
  @page { margin: 16mm 14mm; }
  html, body { background: #ffffff !important; }
  body *:not(:has([data-print-root])):not([data-print-root]):not([data-print-root] *) { display: none !important; }
  :has(> [data-print-root]), :has([data-print-root]) {
    margin: 0 !important; padding: 0 !important; border: 0 !important; box-shadow: none !important;
    max-width: none !important; min-height: 0 !important; position: static !important; background: transparent !important;
  }
  [data-print-root] { border: 0 !important; box-shadow: none !important; padding: 0 !important; max-width: none !important; }
  [data-print-root] section { break-inside: avoid; }
}`;

function ReportSection({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 border-t pt-6">
      <h3 className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight sm:text-xl">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-peach-soft">
          <Icon className="size-5 text-primary" aria-hidden />
        </span>
        {title}
      </h3>
      <div className="space-y-2 text-base leading-relaxed">{children}</div>
    </section>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((text, i) => (
        <li key={i} className="flex gap-3">
          <span className="mt-2.5 size-2 shrink-0 rounded-full bg-primary/70" aria-hidden />
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}

function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

export default async function ParentReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireAuth();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const period = parseReportPeriod(sp.days);
  const { child, report } = await getParentReport(ctx, id, period, toLang(await getLocale()));
  await logChildView(ctx, child.id, "report", { period: String(period) });
  if (child.status === "stopped") {
    // Отзыв согласия останавливает обработку: новый документ для родителей не формируем.
    const tp = await getTranslations("lesson.plan.stopped");
    return <Notice coach="turtle" headingLevel={2} title={tp("title")} text={tp("text")} />;
  }
  const [t, tp] = await Promise.all([
    getTranslations("lesson.report"),
    getLocale().then((locale) => pdfTranslator(resolvePdfLocale(null, locale))),
  ]);

  const to = dateFmt.format(new Date(report.to));
  const range = report.from ? t("period.range", { from: dateFmt.format(new Date(report.from)), to }) : t("period.allRange", { to });
  const periods: { key: ReportPeriod; label: string }[] = [
    ...REPORT_PERIODS.map((d) => ({ key: d as ReportPeriod, label: t(`period.d${d}`) })),
    { key: "all", label: t("period.all") },
  ];
  const coach = isCoachKey(child.coach) ? child.coach : "bear";
  const neverStarted = report.totalLessons === 0;
  // Пока упражнения не проверены авторами методики, родителю об этом говорится прямо — один раз, в первом разделе,
  // где названы упражнения. Метка уходит сама, когда у упражнений появится статус «approved».
  const demoNoteIn: "did" | "pauses" | "home" | null =
    !neverStarted && report.exercises.some((e) => e.demo)
      ? "did"
      : report.stops.some((s) => s.demo)
        ? "pauses"
        : report.home.some((h) => h.demo)
          ? "home"
          : null;
  const demoNote = <p className="text-sm text-muted-foreground">{t("demoExercises")}</p>;

  return (
    <div className="space-y-4">
      <style>{PRINT_CSS}</style>

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <nav aria-label={t("period.label")}>
          <ul className="flex flex-wrap gap-1 rounded-2xl bg-secondary/70 p-1">
            {periods.map((p) => {
              const active = p.key === report.period;
              return (
                <li key={String(p.key)}>
                  <Link
                    href={`/app/children/${child.id}/report?days=${p.key}`}
                    scroll={false}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex min-h-11 items-center rounded-xl px-3.5 text-sm font-medium transition-colors",
                      active ? "bg-card font-semibold shadow-xs" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {p.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          <PrintButton label={t("print")} />
          {/* PDF той же версии, что на экране (для родителя), за выбранный период. Обычная ссылка: файл отдаёт сервер. */}
          <Button asChild className="h-11 rounded-xl px-4">
            <a
              href={reportPdfHref(child.id, "parent", report.period)}
              download
              type="application/pdf"
              title={tp("download.buttonHint")}
              data-testid="report-pdf"
            >
              <Download aria-hidden />
              {tp("download.button")}
            </a>
          </Button>
        </div>
      </div>

      <article
        data-tour="parent-report"
        data-print-root
        className="mx-auto max-w-3xl space-y-6 rounded-3xl border bg-card p-5 shadow-xs sm:p-10"
      >
        <header className="flex items-start gap-4 sm:gap-6">
          <div
            className="w-20 shrink-0 overflow-hidden rounded-2xl p-1 sm:w-28"
            style={{ backgroundColor: COACHES[coach].soft }}
          >
            <CoachImage coach={coach} sizes="112px" alt="" />
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-semibold tracking-wide text-primary uppercase">{t("title")}</p>
            <h2 className="font-display text-2xl leading-tight font-bold tracking-tight sm:text-3xl">{t("heading")}</h2>
            <p className="text-lg font-medium">{t("for", { name: report.childName })}</p>
            <p className="text-sm text-muted-foreground">{range}</p>
          </div>
        </header>

        <ReportSection icon={Footprints} title={t("did.title")}>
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
                          <span className="size-7 overflow-hidden rounded-full" style={{ backgroundColor: c.soft }}>
                            <CoachImage coach={c.key} variant="avatar" sizes="28px" alt="" />
                          </span>
                          {ex.name}
                        </li>
                      );
                    })}
                  </ul>
                  {demoNoteIn === "did" && demoNote}
                </>
              )}
            </>
          )}
        </ReportSection>

        <ReportSection icon={Sun} title={t("better.title")}>
          {report.better.length > 0 ? (
            <>
              <p className="text-muted-foreground">{t("better.note")}</p>
              <Bullets items={report.better.map((d) => capitalize(DOMAIN_PARENT_TEXT[d].better))} />
            </>
          ) : (
            <p>{t("better.empty")}</p>
          )}
        </ReportSection>

        {report.working.length > 0 && (
          <ReportSection icon={Sprout} title={neverStarted ? t("working.titleStart") : t("working.title")}>
            <Bullets
              items={report.working.map((d) =>
                capitalize(neverStarted ? DOMAIN_PARENT_TEXT[d].what : DOMAIN_PARENT_TEXT[d].working),
              )}
            />
          </ReportSection>
        )}

        {report.stops.length > 0 && (
          <ReportSection icon={PauseCircle} title={t("pauses.title")}>
            <Bullets
              items={report.stops.map((s) => t("pauses.item", { exercise: s.exercise, reason: t(`pauses.reasons.${s.reason}`) }))}
            />
            <p className="text-muted-foreground">{t("pauses.note")}</p>
            {demoNoteIn === "pauses" && demoNote}
          </ReportSection>
        )}

        <ReportSection icon={Home} title={t("home.title")}>
          {report.home.length > 0 ? (
            <>
              <p>{t("home.list")}</p>
              <Bullets items={report.home.map((h) => h.name)} />
              {demoNoteIn === "home" && demoNote}
            </>
          ) : (
            <p>{t("home.none")}</p>
          )}
        </ReportSection>

        <footer className="space-y-4 border-t pt-6 text-sm">
          <dl className="grid gap-3 sm:grid-cols-3">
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
          {child.isDemo && <p className="text-xs text-muted-foreground">{DEMO_DATA_NOTE}</p>}
        </footer>
      </article>

      <aside
        aria-labelledby="report-pdf-specialist-title"
        className="mx-auto flex max-w-3xl flex-col gap-3 rounded-2xl border bg-secondary/50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 print:hidden"
      >
        <div className="flex gap-3">
          <FileChartColumn className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div className="space-y-1">
            <h2 id="report-pdf-specialist-title" className="font-semibold">
              {tp("download.specialistTitle")}
            </h2>
            <p className="text-sm text-muted-foreground">{tp("download.specialistText")}</p>
          </div>
        </div>
        <Button asChild variant="outline" className="h-11 shrink-0 rounded-xl px-4">
          <a
            href={reportPdfHref(child.id, "specialist", report.period)}
            download
            type="application/pdf"
            data-testid="report-pdf-specialist"
          >
            <Download aria-hidden />
            {tp("download.specialistButton")}
          </a>
        </Button>
      </aside>
    </div>
  );
}
