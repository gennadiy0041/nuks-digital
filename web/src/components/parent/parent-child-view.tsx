import { Archive, ShieldOff, Sparkles } from "lucide-react";
import { CoachImage } from "@/components/coach-image";
import { ConsentCard } from "@/components/parent/consent-card";
import { HomeTasksCard } from "@/components/parent/home-tasks";
import { getParentT } from "@/components/parent/intl";
import { ReportCard } from "@/components/parent/report-card";
import { RightsCard } from "@/components/parent/rights-card";
import { Heading, type HeadingBase } from "@/components/parent/section";
import { COACHES, isCoachKey } from "@/lib/coaches";
import type { ParentChildViewData } from "@/lib/dal/parents";

/**
 * Экран ребёнка в кабинете родителя — один и тот же компонент для родителя и для предпросмотра специалиста
 * («Так видит родитель»). Раскладка — по ширине контейнера (@container), поэтому в рамке предпросмотра она та же,
 * что у родителя на телефоне или планшете. В предпросмотре кнопки неактивны.
 */
export async function ParentChildView({
  data,
  mode,
  basePath,
  signer,
  welcome = false,
  now,
}: {
  data: ParentChildViewData;
  mode: "parent" | "preview";
  /** Адрес страницы (ссылки периода отчёта). */
  basePath: string;
  /** Вошедший законный представитель — для подписи согласия. */
  signer: { name: string; relation: string } | null;
  /** Первый вход по приглашению: короткое «Добро пожаловать». */
  welcome?: boolean;
  now: Date;
}) {
  const t = await getParentT("view");
  const preview = mode === "preview";
  const base: HeadingBase = preview ? 3 : 2;
  const coach = isCoachKey(data.child.coach) ? data.child.coach : "bear";
  const info = COACHES[coach];
  const specialist = data.report.specialist;
  const stopped = data.child.status === "stopped";
  const archived = data.child.status === "archived";
  const readyTasks = data.tasks.filter((task) => task.pausedReasons.length === 0).length;

  const sections = [
    { id: "report", label: t("nav.report") },
    { id: "home", label: t("nav.home") },
    { id: "consent", label: t("nav.consent") },
    { id: "rights", label: t("nav.rights") },
  ];

  return (
    <div className="@container">
      <div className="space-y-5 @lg:space-y-6">
        {welcome && (
          <div role="status" className="flex items-start gap-3 rounded-3xl border border-olive/25 bg-success-soft p-4 @lg:p-5">
            <Sparkles className="mt-0.5 size-5 shrink-0 text-olive" aria-hidden />
            <div className="space-y-1">
              <p className="font-semibold">{t("welcome.title")}</p>
              <p className="leading-relaxed">{t("welcome.text")}</p>
            </div>
          </div>
        )}

        <header className="felt flex items-center gap-4 overflow-hidden rounded-3xl border border-[#ead3bd] bg-peach-soft p-4 @lg:gap-6 @lg:p-6">
          <div className="w-20 shrink-0 rounded-2xl p-1 @lg:w-28" style={{ backgroundColor: info.soft }}>
            <CoachImage coach={coach} sizes="112px" alt="" priority={!preview} />
          </div>
          <div className="min-w-0 space-y-1">
            {preview ? (
              <p className="font-display text-2xl leading-tight font-bold tracking-tight break-words @lg:text-3xl">{data.child.name}</p>
            ) : (
              <Heading level={1} className="font-display text-2xl leading-tight font-bold tracking-tight break-words @lg:text-3xl">
                {data.child.name}
              </Heading>
            )}
            <p className="text-[15px] leading-snug">{data.centerName}</p>
            {specialist && (
              <p className="text-sm text-muted-foreground">
                {specialist.title
                  ? t("specialistWithTitle", { name: specialist.name, title: specialist.title })
                  : t("specialist", { name: specialist.name })}
              </p>
            )}
            {data.child.isDemo && <p className="text-sm font-medium text-muted-foreground">{t("demoChild")}</p>}
          </div>
        </header>

        {stopped && (
          <div className="flex items-start gap-3 rounded-3xl border border-destructive/25 bg-danger-soft p-4 @lg:p-5">
            <ShieldOff className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
            <div className="space-y-1">
              <p className="font-semibold">{t("stopped.title")}</p>
              <p className="leading-relaxed">{t("stopped.text")}</p>
              <a href="#consent" className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline">
                {t("stopped.action")}
              </a>
            </div>
          </div>
        )}
        {archived && (
          <div className="flex items-start gap-3 rounded-3xl border bg-secondary/70 p-4 @lg:p-5">
            <Archive className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
            <div className="space-y-1">
              <p className="font-semibold">{t("archived.title")}</p>
              <p className="leading-relaxed">{t("archived.text")}</p>
            </div>
          </div>
        )}

        <nav aria-label={t("nav.label")} className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none]">
          <ul className="flex min-w-max gap-2">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="inline-flex min-h-11 items-center rounded-full border bg-card px-4 text-[15px] font-medium shadow-xs transition-colors hover:border-primary/40 hover:bg-peach-soft"
                >
                  {s.label}
                  {s.id === "home" && readyTasks > 0 && (
                    <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold">{readyTasks}</span>
                  )}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <ReportCard report={data.report} childId={data.child.id} basePath={basePath} base={base} preview={preview} now={now} />
        <HomeTasksCard
          childId={data.child.id}
          tasks={data.tasks}
          base={base}
          childStatus={data.child.status}
          preview={preview}
          now={now}
        />
        <ConsentCard
          childId={data.child.id}
          childName={data.child.name}
          consent={data.consent}
          signer={signer}
          base={base}
          preview={preview}
          now={now}
        />
        <RightsCard
          childId={data.child.id}
          childName={data.child.name}
          centerName={data.centerName}
          requests={data.requests}
          base={base}
          preview={preview}
          now={now}
        />
      </div>
    </div>
  );
}
