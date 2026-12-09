"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, ClipboardList, PauseCircle, Search, UserPlus, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { DomainLevels } from "@nuks/engine";
import { ChildAvatar } from "@/components/cabinet/child-avatar";
import { DomainMiniBars } from "@/components/cabinet/domain-bars";
import { ChildStatusBadge, ConstraintChips, EmptyState, GoalChips } from "@/components/cabinet/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface ChildCardData {
  id: string;
  displayName: string;
  ageText: string;
  coach: string;
  goals: string[];
  constraints: string[];
  status: string;
  levels: DomainLevels | null;
  lastLessonText: string | null;
  pausedCount: number;
}

function ChildCard({ child }: { child: ChildCardData }) {
  const t = useTranslations("cabinet");
  const archived = child.status === "archived";
  return (
    <article
      data-testid="child-card"
      className={cn(
        "group relative flex h-full flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm transition-[box-shadow,border-color] hover:border-primary/40 hover:shadow-md has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring",
        archived && "bg-card/70",
      )}
    >
      <div className="flex items-start gap-3">
        <ChildAvatar coach={child.coach} size={56} dimmed={archived} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg leading-tight font-semibold">
            {/* Растянутая ссылка: вся карточка кликабельна, а текст внутри читается скринридером отдельно */}
            <Link
              href={`/app/children/${child.id}`}
              className="outline-none after:absolute after:inset-0 after:rounded-2xl after:content-['']"
            >
              {child.displayName}
            </Link>
          </h2>
          <p className="text-sm text-muted-foreground">{child.ageText}</p>
          {child.status !== "active" && <ChildStatusBadge status={child.status} className="mt-2" />}
        </div>
        <ChevronRight className="mt-1 size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
      </div>

      {child.levels ? (
        <DomainMiniBars levels={child.levels} />
      ) : (
        <p className="flex items-start gap-2 rounded-xl bg-accent/70 px-3 py-2.5 text-sm text-accent-foreground">
          <ClipboardList className="mt-0.5 size-4 shrink-0" aria-hidden />
          {child.status === "active" ? t("children.notAssessed") : t("children.notAssessedShort")}
        </p>
      )}

      {(child.goals.length > 0 || child.constraints.length > 0) && (
        <div className="space-y-1.5">
          <GoalChips goals={child.goals} />
          <ConstraintChips constraints={child.constraints} />
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="size-3.5" aria-hidden />
          {child.lastLessonText ? t("children.lastLesson", { date: child.lastLessonText }) : t("children.noLessons")}
        </span>
        {child.pausedCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 font-medium text-foreground">
            <PauseCircle className="size-3.5 text-warning" aria-hidden />
            {t("children.paused", { count: child.pausedCount })}
          </span>
        )}
      </div>
    </article>
  );
}

/** Список детей с поиском по имени (на клиенте: данных немного, всё уже на странице). */
export function ChildrenList({ items }: { items: ChildCardData[] }) {
  const t = useTranslations("cabinet");
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const q = query.trim().toLocaleLowerCase(locale);
  const { current, archived } = useMemo(() => {
    const match = (c: ChildCardData) => !q || c.displayName.toLocaleLowerCase(locale).includes(q);
    return {
      current: items.filter((c) => c.status !== "archived" && match(c)),
      archived: items.filter((c) => c.status === "archived" && match(c)),
    };
  }, [items, q, locale]);

  if (items.length === 0) {
    return (
      <EmptyState
        coach="bear"
        title={t("children.emptyTitle")}
        description={t("children.emptyText")}
        action={
          <Button asChild className="h-11 rounded-xl px-5">
            <Link href="/app/children/new">
              <UserPlus className="size-4" aria-hidden />
              {t("children.add")}
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6" data-tour="children-list">
      <div role="search" className="relative max-w-md">
        <label htmlFor="children-search" className="sr-only">
          {t("children.searchLabel")}
        </label>
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          id="children-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("children.searchPlaceholder")}
          autoComplete="off"
          // Своя кнопка «Очистить поиск» ниже — встроенный «×» браузера (Chrome, Edge, Safari) скрываем, чтобы не было двух.
          className="h-12 rounded-xl bg-card pr-11 pl-11 text-base [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-cancel-button]:appearance-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute top-1/2 right-1 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
            aria-label={t("children.searchClear")}
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {q ? t("children.searchResults", { count: current.length + archived.length }) : ""}
      </p>

      {current.length === 0 && archived.length === 0 ? (
        <p className="rounded-2xl bg-secondary/40 p-6 text-center text-muted-foreground">{t("children.nothingFound", { query: query.trim() })}</p>
      ) : (
        <>
          {current.length > 0 && (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {current.map((c) => (
                <li key={c.id}>
                  <ChildCard child={c} />
                </li>
              ))}
            </ul>
          )}
          {archived.length > 0 && (
            <section aria-labelledby="archived-title" className="space-y-3 pt-2">
              <h2 id="archived-title" className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                {t("children.archivedTitle", { count: archived.length })}
              </h2>
              <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {archived.map((c) => (
                  <li key={c.id}>
                    <ChildCard child={c} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
