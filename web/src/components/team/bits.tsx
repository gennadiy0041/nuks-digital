import { cn } from "@/lib/utils";

/** Инициалы для круглого аватара специалиста: «Ирина Демидова» → «ИД». */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("") || "?").slice(0, 2);
}

/** Круглый аватар с инициалами (декоративный: имя всегда написано рядом). */
export function PersonAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-full bg-peach-soft font-display text-sm font-bold text-[#8f4430] ring-1 ring-black/5",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

const ROLE_TONE: Record<string, string> = {
  owner: "bg-primary/10 text-[#8f4430] border-primary/25",
  admin: "bg-ai-soft text-ai border-ai/20",
  member: "bg-secondary text-foreground/85 border-border",
};

/** Метка роли: руководитель / старший специалист / специалист. */
export function RoleBadge({ role, label, className }: { role: string; label: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        ROLE_TONE[role] ?? ROLE_TONE.member,
        className,
      )}
    >
      {label}
    </span>
  );
}

/** Карточка-раздел раздела руководителя (h2 + пояснение + действие справа). */
export function TeamSection({
  id,
  title,
  description,
  action,
  children,
  className,
}: {
  id: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("scroll-mt-24 rounded-2xl border bg-card p-4 shadow-sm sm:p-6", className)}>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h2 id={`${id}-title`} className="text-lg font-semibold leading-snug">
            {title}
          </h2>
          {description && <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}
