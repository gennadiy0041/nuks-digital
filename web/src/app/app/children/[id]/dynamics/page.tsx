import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ArrowDown, ArrowUp, ChevronDown, Minus, OctagonPause } from "lucide-react";
import { DOMAIN_CODES, demoDataNote, domainName, stopReasonText } from "@nuks/engine";
import { DomainDynamicsChart, DomainSymbol, type DynamicsDomain } from "@/components/charts/domain-dynamics-chart";
import { LessonQChart } from "@/components/charts/lesson-q-chart";
import { levelRange } from "@/components/charts/level-range";
import { Sparkline } from "@/components/charts/sparkline";
import { formatScore } from "@/components/cabinet/when";
import { Section } from "@/components/lesson/bits";
import { exerciseName, toLang } from "@/components/lesson/format";
import { Notice } from "@/components/lesson/notice";
import { getAppLocale } from "@/i18n/locale";
import { requireAuth } from "@/lib/auth/context";
import { logChildView } from "@/lib/dal/lessons";
import { getDynamics } from "@/lib/dal/reports";
import { DOMAIN_COLORS } from "@/lib/domains";
import { formatDate, formatDateShort } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lesson.dynamics");
  return { title: t("title") };
}

function DataTable({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[560px] text-sm">{children}</table>
    </div>
  );
}

function TableDisclosure({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="group mt-4">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-secondary/70 [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
        {label}
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

export default async function DynamicsPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAuth();
  const { id } = await params;
  const { child, dynamics } = await getDynamics(ctx, id);
  await logChildView(ctx, child.id, "dynamics");
  const [t, locale] = await Promise.all([getTranslations("lesson"), getAppLocale()]);
  const lang = toLang(locale);

  if (dynamics.points.length === 0) {
    return (
      <Notice
        headingLevel={2}
        title={t("dynamics.noAssessment.title")}
        text={t("dynamics.noAssessment.text")}
        action={{ href: `/app/children/${child.id}/assessment`, label: t("dynamics.noAssessment.cta") }}
      />
    );
  }

  const domains: (DynamicsDomain & { name: string })[] = DOMAIN_CODES.map((code) => ({
    code,
    short: domainName(code, lang, true),
    name: domainName(code, lang),
    color: DOMAIN_COLORS[code],
  }));
  const points = dynamics.points;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const lessons = points.filter((p) => p.kind === "lesson");
  const caption = child.isDemo ? demoDataNote(lang) : undefined;
  const range = levelRange(points.flatMap((p) => DOMAIN_CODES.map((d) => p.levels[d])));
  const kindLabel = (kind: (typeof points)[number]["kind"]) =>
    kind === "lesson"
      ? t("dynamics.chart.lesson")
      : kind === "reassessment"
        ? t("dynamics.chart.reassessment")
        : t("dynamics.chart.assessment");

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{t("dynamics.title")}</h2>
        <p className="text-muted-foreground">{t("dynamics.subtitle")}</p>
      </header>

      <section aria-labelledby="dyn-now" className="space-y-3">
        <h3 id="dyn-now" className="font-display text-lg font-bold tracking-tight">
          {t("dynamics.tiles.title")}
        </h3>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {domains.map((d) => {
            const now = last.levels[d.code];
            const delta = now - first.levels[d.code];
            return (
              <li key={d.code} className="flex flex-col gap-1.5 rounded-2xl border bg-card p-3.5 shadow-xs" title={d.name}>
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <DomainSymbol code={d.code} color={d.color} size={18} />
                  <span className="leading-tight">{d.short}</span>
                </p>
                <p className="text-3xl font-semibold tracking-tight">{now}</p>
                <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                  {points.length === 1 ? null : delta > 0 ? (
                    <ArrowUp className="size-3.5 text-foreground" aria-hidden />
                  ) : delta < 0 ? (
                    <ArrowDown className="size-3.5 text-foreground" aria-hidden />
                  ) : (
                    <Minus className="size-3.5" aria-hidden />
                  )}
                  {points.length === 1 ? null : delta === 0 ? (
                    t("dynamics.tiles.unchanged")
                  ) : (
                    <span className="font-semibold text-foreground tabular-nums">
                      {delta > 0 ? "+" : "−"}
                      {Math.abs(delta)}
                    </span>
                  )}
                  <span>
                    {points.length === 1
                      ? t("dynamics.tiles.fromAssessment", { date: formatDate(first.at, { locale }) })
                      : t("dynamics.tiles.since", { date: formatDate(first.at, { locale }) })}
                  </span>
                </p>
                {points.length > 1 && (
                  <Sparkline
                    values={points.map((p) => p.levels[d.code])}
                    color={d.color}
                    min={range.lo}
                    max={range.hi}
                    className="mt-1 h-8 w-[120px] max-w-full"
                  />
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <Section
        data-tour="dynamics-chart"
        headingLevel={3}
        title={t("dynamics.chart.title")}
        subtitle={lessons.length === 0 ? t("dynamics.noLessons") : undefined}
      >
        {lessons.length > 0 ? (
          <DomainDynamicsChart
            domains={domains.map(({ code, short, color }) => ({ code, short, color }))}
            points={points.map((p) => ({ id: p.id, at: p.at, kind: p.kind, levels: p.levels, avgQ: p.avgQ }))}
            range={range}
            caption={caption}
          />
        ) : (
          caption && <p className="text-xs text-muted-foreground">{caption}</p>
        )}
        <TableDisclosure label={t("dynamics.chart.table")}>
          <DataTable>
            <caption className="sr-only">{t("dynamics.chart.title")}</caption>
            <thead className="bg-secondary/60 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold">
                  {t("dynamics.chart.date")}
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  {t("dynamics.chart.event")}
                </th>
                {domains.map((d) => (
                  <th key={d.code} scope="col" className="px-3 py-2 text-right font-semibold" title={d.name}>
                    {d.short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.id} className="border-t">
                  <th scope="row" className="px-3 py-2 text-left font-medium whitespace-nowrap tabular-nums">
                    {formatDateShort(p.at, locale)}
                  </th>
                  <td className="px-3 py-2 whitespace-nowrap">{kindLabel(p.kind)}</td>
                  {domains.map((d) => (
                    <td key={d.code} className="px-3 py-2 text-right tabular-nums">
                      {p.levels[d.code]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </DataTable>
        </TableDisclosure>
      </Section>

      {lessons.length > 0 && (
        <Section headingLevel={3} title={t("dynamics.q.title")} subtitle={t("dynamics.q.subtitle")}>
          <LessonQChart
            points={lessons
              .filter((p) => p.avgQ !== null)
              .map((p) => ({ id: p.id, at: p.at, avgQ: p.avgQ ?? 0, rated: p.rated, stopped: p.stopped }))}
          />
          {caption && <p className="mt-2 text-xs text-muted-foreground">{caption}</p>}
          <TableDisclosure label={t("dynamics.q.table")}>
            <DataTable>
              <caption className="sr-only">{t("dynamics.q.title")}</caption>
              <thead className="bg-secondary/60 text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    {t("dynamics.chart.date")}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">
                    {t("dynamics.q.title")}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">
                    {t("summary.tiles.rated")}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">
                    {t("summary.tiles.stopped")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {lessons.map((p) => (
                  <tr key={p.id} className="border-t">
                    <th scope="row" className="px-3 py-2 text-left font-medium tabular-nums">
                      {formatDateShort(p.at, locale)}
                    </th>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {p.avgQ === null ? "—" : t("dynamics.q.value", { value: formatScore(p.avgQ, locale) })}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.rated}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.stopped}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </TableDisclosure>
        </Section>
      )}

      {dynamics.stops.length > 0 && (
        <Section headingLevel={3} title={t("dynamics.stops.title")} subtitle={t("dynamics.stops.text")}>
          <ul className="space-y-2">
            {dynamics.stops.map((s, i) => (
              <li key={`${s.lessonId}-${i}`} className="flex gap-3 rounded-xl bg-danger-soft/60 px-3 py-2.5 text-sm">
                <OctagonPause className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                <span>
                  <span className="font-semibold">{exerciseName(s.exerciseId, lang)}</span>
                  <span className="text-muted-foreground"> · {formatDate(s.at, { locale })}</span>
                  {s.reason && <span className="block">{stopReasonText(s.reason, lang)}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
