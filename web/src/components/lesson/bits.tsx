import type { PlanRole } from "@nuks/engine";
import { cn } from "@/lib/utils";

/**
 * Мелкие общие элементы экранов плана, занятия и итогов. Без хуков — годятся и для серверных, и для клиентских компонентов.
 * Цвет — только фон-подложка; смысл несёт текст (контраст AA: тёмный текст на светлой подложке).
 */

const ROLE_STYLE: Record<PlanRole, string> = {
  warmup: "bg-success-soft",
  main: "bg-peach-soft",
  game: "bg-ai-soft",
  finish: "bg-secondary",
};

const ROLE_DOT: Record<PlanRole, string> = {
  warmup: "bg-success",
  main: "bg-primary",
  game: "bg-ai",
  finish: "bg-domain-reg",
};

export function RoleBadge({ role, label, className }: { role: PlanRole; label: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold text-foreground",
        ROLE_STYLE[role] ?? "bg-secondary",
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", ROLE_DOT[role] ?? "bg-muted-foreground")} aria-hidden />
      {label}
    </span>
  );
}

/** Сложность 1–5 точками; подпись — для скринридера и подсказки. */
export function DifficultyDots({ value, label, className }: { value: number; label: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1", className)} title={label}>
      <span className="sr-only">{label}</span>
      <span className="inline-flex gap-0.5" aria-hidden>
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className={cn("size-1.5 rounded-full", n <= value ? "bg-foreground/70" : "bg-foreground/15")} />
        ))}
      </span>
    </span>
  );
}

/** Карточка-секция кабинета: заголовок, подзаголовок, действия справа. */
export function Section({
  title,
  subtitle,
  actions,
  children,
  className,
  headingLevel = 2,
  ...rest
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  headingLevel?: 2 | 3;
} & Omit<React.ComponentProps<"section">, "title">) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <section className={cn("rounded-2xl border bg-card p-4 shadow-xs sm:p-6", className)} {...rest}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <H className="font-display text-lg font-bold tracking-tight sm:text-xl">{title}</H>
          {subtitle && <p className="max-w-prose text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

/** Округление для специалиста: «2,3» (ru, kk), «2.3» (en). Без разделителя тысяч — как раньше. */
export function formatDecimal(x: number, digits = 1, locale: string = "ru"): string {
  const fixed = x.toFixed(digits);
  return locale === "en" ? fixed : fixed.replace(".", ",");
}
