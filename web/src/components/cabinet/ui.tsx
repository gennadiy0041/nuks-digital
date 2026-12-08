import { Archive, CircleCheck, ShieldOff } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { constraintName, constraintSource, goalName, type ConstraintKey, type CoachKey, type GoalKey } from "@nuks/engine";
import { CoachImage } from "@/components/coach-image";
import { toLang } from "@/components/lesson/format";
import { cn } from "@/lib/utils";

/** Заголовок страницы кабинета: h1, подзаголовок и действия справа (на телефоне — под заголовком). */
export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0 space-y-1.5">
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="max-w-2xl text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Карточка-раздел: заголовок h2 (или h3), описание, действие справа. */
export function Section({
  title,
  description,
  action,
  children,
  className,
  headingLevel = 2,
  id,
  ...rest
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  headingLevel?: 2 | 3;
  id?: string;
} & Omit<React.ComponentProps<"section">, "title">) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn("rounded-2xl border bg-card p-5 shadow-sm sm:p-6", className)}
      {...rest}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <Heading id={headingId} className="text-lg font-semibold leading-snug">
            {title}
          </Heading>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/** Статус обработки данных ребёнка: действует согласие / обработка остановлена / архив. */
export function ChildStatusBadge({ status, className }: { status: string; className?: string }) {
  const t = useTranslations("cabinet");
  if (status === "archived") {
    return (
      <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground", className)}>
        <Archive className="size-3.5" aria-hidden />
        {t("status.archived")}
      </span>
    );
  }
  if (status === "stopped") {
    return (
      <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-2.5 py-1 text-xs font-semibold text-destructive", className)}>
        <ShieldOff className="size-3.5" aria-hidden />
        {t("status.stopped")}
      </span>
    );
  }
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 text-xs font-medium text-foreground", className)}>
      <CircleCheck className="size-3.5 text-success" aria-hidden />
      {t("status.active")}
    </span>
  );
}

/** Цели семьи — мягкие джинсовые чипы (незнакомый ключ выводится как есть). */
export function GoalChips({ goals, className }: { goals: string[]; className?: string }) {
  const lang = toLang(useLocale());
  if (goals.length === 0) return null;
  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)}>
      {goals.map((g) => (
        <li key={g} className="rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground">
          {goalName(g as GoalKey, lang)}
        </li>
      ))}
    </ul>
  );
}

/** Ограничения нагрузки (без диагнозов) — нейтральные чипы; с источником сведений по желанию. */
export function ConstraintChips({
  constraints,
  withSource = false,
  className,
}: {
  constraints: string[];
  withSource?: boolean;
  className?: string;
}) {
  const lang = toLang(useLocale());
  if (constraints.length === 0) return null;
  if (withSource) {
    return (
      <ul className={cn("space-y-2", className)}>
        {constraints.map((c) => (
          <li key={c} className="rounded-xl border bg-secondary/40 px-3 py-2">
            <p className="text-sm font-medium">{constraintName(c as ConstraintKey, lang)}</p>
            <p className="text-xs text-muted-foreground">{constraintSource(c as ConstraintKey, lang)}</p>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)}>
      {constraints.map((c) => (
        <li key={c} className="rounded-full border border-border bg-secondary/60 px-2.5 py-1 text-xs font-medium text-foreground">
          {constraintName(c as ConstraintKey, lang)}
        </li>
      ))}
    </ul>
  );
}

/** Пустое состояние с зверушкой: спокойно объясняет, что делать дальше. */
export function EmptyState({
  coach = "owl",
  title,
  description,
  action,
  className,
  compact = false,
}: {
  coach?: CoachKey;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 rounded-2xl bg-secondary/40 px-5 text-center", compact ? "py-6" : "py-10", className)}>
      <div className={compact ? "w-16" : "w-24"} aria-hidden>
        <CoachImage coach={coach} alt="" sizes="96px" />
      </div>
      <p className="font-semibold">{title}</p>
      {description && <p className="max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
