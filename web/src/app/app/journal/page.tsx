import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { auditDetails, auditLabel, isActionGroup } from "@/components/cabinet/audit-format";
import { JournalFilters } from "@/components/cabinet/journal-filters";
import { PageHeader } from "@/components/cabinet/ui";
import { kzDayKey, relativeDay } from "@/components/cabinet/when";
import { toLang } from "@/components/lesson/format";
import { getAppLocale } from "@/i18n/locale";
import { requireAuth } from "@/lib/auth/context";
import { journalChildren, listJournal, type JournalEntry } from "@/lib/dal/journal";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cabinet");
  return { title: t("journal.metaTitle") };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function pageHref(page: number, childId: string | null, group: string | null) {
  const params = new URLSearchParams();
  if (childId) params.set("child", childId);
  if (group) params.set("group", group);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/app/journal?${qs}` : "/app/journal";
}

export default async function JournalPage({ searchParams }: { searchParams: SearchParams }) {
  const ctx = await requireAuth();
  const t = await getTranslations("cabinet");
  const locale = await getAppLocale();
  const lang = toLang(locale);
  const sp = await searchParams;
  const now = new Date();

  const options = await journalChildren(ctx, locale);
  const requestedChild = first(sp.child);
  // id ребёнка из адреса принимаем, только если он доступен в контексте
  const childId = requestedChild && options.some((c) => c.id === requestedChild) ? requestedChild : null;
  const requestedGroup = first(sp.group);
  const group = isActionGroup(requestedGroup) ? requestedGroup : null;
  const pageParam = Number.parseInt(first(sp.page) ?? "1", 10);
  const { entries, total, page, pageCount } = await listJournal(ctx, {
    childId,
    group,
    page: Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1,
  });

  // Группировка по дням (по Казахстану)
  const days: { key: string; label: string; items: JournalEntry[] }[] = [];
  for (const e of entries) {
    const key = kzDayKey(e.createdAt);
    let day = days[days.length - 1];
    if (!day || day.key !== key) {
      const rel = relativeDay(e.createdAt, now);
      day = { key, label: rel ? t(`when.${rel}`) : formatDate(e.createdAt, { locale, now }), items: [] };
      days.push(day);
    }
    day.items.push(e);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("journal.title")} description={ctx.isHead ? t("journal.subtitle") : t("journal.subtitleMember")} />

      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm sm:flex-row sm:items-end sm:justify-between sm:p-5">
        <JournalFilters options={options} childId={childId} group={group} />
        <p className="shrink-0 text-sm text-muted-foreground" aria-live="polite">
          {t("journal.total", { count: total })}
        </p>
      </div>

      {entries.length === 0 ? (
        <p className="rounded-2xl border bg-card p-8 text-center text-muted-foreground">
          {childId || group ? t("journal.emptyFiltered") : t("journal.empty")}
        </p>
      ) : (
        <div className="space-y-6">
          {days.map((day) => (
            <section key={day.key} aria-labelledby={`day-${day.key}`} className="rounded-2xl border bg-card px-4 shadow-sm sm:px-6">
              <h2
                id={`day-${day.key}`}
                className="sticky top-[4.25rem] z-10 -mx-4 rounded-t-2xl border-b bg-card/95 px-4 py-3 text-sm font-semibold backdrop-blur first-letter:uppercase sm:-mx-6 sm:px-6 lg:top-0"
              >
                {day.label}
              </h2>
              <ol className="divide-y">
                {day.items.map((e) => {
                  const details = auditDetails(e, t, lang);
                  const actor = e.isMe ? t("common.you") : (e.actorName ?? t("common.systemActor"));
                  return (
                    <li key={e.id} className="grid gap-1 py-3.5 sm:grid-cols-[4rem_minmax(0,1fr)_minmax(0,13rem)] sm:gap-4">
                      <time dateTime={e.createdAt.toISOString()} className="text-sm text-muted-foreground tabular-nums">
                        {formatTime(e.createdAt, locale)}
                      </time>
                      <div className="min-w-0">
                        <p className={cn("text-sm font-medium", (e.action === "child.view" || e.action === "parent.view") && "font-normal")}>{auditLabel(e, t)}</p>
                        {details.length > 0 && <p className="text-sm text-muted-foreground">{details.join(" · ")}</p>}
                      </div>
                      <div className="flex flex-wrap gap-x-2 text-sm sm:block sm:text-right">
                        {e.child ? (
                          <Link href={`/app/children/${e.child.id}`} className="font-medium text-primary hover:underline">
                            {e.child.displayName}
                          </Link>
                        ) : e.childDeleted ? (
                          <span className="text-muted-foreground">{t("journal.deletedChild")}</span>
                        ) : e.hadChild ? (
                          <span className="text-muted-foreground">{t("journal.unavailableChild")}</span>
                        ) : null}
                        <p className="text-muted-foreground">{actor}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}

      {pageCount > 1 && (
        <nav aria-label={t("journal.pagination")} className="flex items-center justify-between gap-3">
          {page > 1 ? (
            <Link
              href={pageHref(page - 1, childId, group)}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl border bg-card px-4 text-sm font-medium hover:bg-secondary/60"
            >
              <ChevronLeft className="size-4" aria-hidden />
              {t("journal.prev")}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted-foreground">{t("journal.page", { page, pages: pageCount })}</span>
          {page < pageCount ? (
            <Link
              href={pageHref(page + 1, childId, group)}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl border bg-card px-4 text-sm font-medium hover:bg-secondary/60"
            >
              {t("journal.next")}
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
