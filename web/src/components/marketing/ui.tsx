import { cn } from "@/lib/utils";

/**
 * Общие блоки публичной части: контейнер, секция, заголовок секции и стили кнопок-ссылок.
 * Терракота для мелкого текста — #8f4430: на персиковом фоне контраст ≥ 5:1 (токен --primary даёт 4,5 на peach-soft).
 */

export const ACCENT_TEXT = "text-[#8f4430]";

export const buttonPrimary =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-base font-semibold text-primary-foreground shadow-[0_10px_24px_-14px_rgba(143,68,48,0.9)] transition-colors hover:bg-[#954a33] disabled:cursor-not-allowed disabled:opacity-70";

export const buttonSecondary =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-foreground/15 bg-card px-6 text-base font-semibold text-foreground transition-colors hover:border-foreground/30 hover:bg-secondary";

export const buttonGhost =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold text-foreground/85 transition-colors hover:bg-secondary hover:text-foreground";

export const textLink =
  "font-semibold text-[#8f4430] underline decoration-[#8f4430]/40 underline-offset-4 transition-colors hover:decoration-[#8f4430]";

export function Container({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8", className)}>{children}</div>;
}

/**
 * Секция лендинга ниже первого экрана. content-visibility: auto — браузер не считает стили и раскладку секций,
 * пока они далеко от экрана: первая отрисовка на телефоне считает только первый экран (Lighthouse mobile, FCP/TBT).
 * Текст остаётся в DOM: поиск по странице, якоря (#pricing), скринридеры и Tab работают как обычно.
 * contain-intrinsic-size — примерная высота до первой отрисовки; «auto» запоминает настоящую.
 */
export function Section({
  id,
  labelledBy,
  className,
  children,
}: {
  id?: string;
  labelledBy?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={cn(
        "scroll-mt-16 py-16 [contain-intrinsic-size:auto_1000px] [content-visibility:auto] sm:py-20 lg:py-24",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function Eyebrow({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <p className={cn("text-[13px] font-semibold uppercase tracking-[0.14em]", ACCENT_TEXT, className)}>{children}</p>
  );
}

export function SectionHeading({
  id,
  eyebrow,
  title,
  lead,
  center = false,
  className,
}: {
  id: string;
  eyebrow: string;
  title: string;
  lead?: React.ReactNode;
  center?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("max-w-3xl", center && "mx-auto text-center", className)}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2
        id={id}
        className="mt-3 font-display text-[1.55rem] leading-[1.2] font-bold tracking-tight text-balance sm:text-3xl lg:text-[2.35rem]"
      >
        {title}
      </h2>
      {lead && <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{lead}</p>}
    </div>
  );
}

/** Круглая «войлочная» плашка под иконку. */
export function IconBadge({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-peach-soft text-[#8f4430] shadow-[inset_0_-2px_0_rgba(143,68,48,0.12)] [&_svg]:size-6",
        className,
      )}
    >
      {children}
    </span>
  );
}
