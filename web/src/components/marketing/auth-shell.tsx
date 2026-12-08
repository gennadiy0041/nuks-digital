import Image from "next/image";
import type { CoachKey } from "@nuks/engine";
import { COACHES } from "@/lib/coaches";
import { cn } from "@/lib/utils";

/**
 * Спокойная оболочка страниц входа и регистрации: персиковый войлочный фон, карточка по центру
 * и зверушка, которая выглядывает из-за верхнего края карточки (карточка перекрывает её нижнюю часть).
 */
export function AuthShell({
  coach,
  title,
  subtitle,
  width = "md",
  children,
  below,
}: {
  coach: CoachKey;
  title: string;
  subtitle?: React.ReactNode;
  width?: "md" | "lg";
  children: React.ReactNode;
  below?: React.ReactNode;
}) {
  const c = COACHES[coach];
  return (
    <div className="felt bg-peach-soft">
      <div className="mx-auto flex min-h-[calc(100dvh-4rem)] w-full flex-col items-center px-4 pt-20 pb-12 sm:px-6 sm:pt-24 sm:pb-16">
        <div className={cn("relative w-full", width === "md" ? "max-w-md" : "max-w-xl")}>
          <div aria-hidden className="pointer-events-none absolute -top-[4.6rem] right-6 w-24 sm:right-8 sm:w-28">
            {/* Над сгибом на телефоне: грузим сразу, без ленивой загрузки (иначе это поздний LCP). */}
            <Image
              src={c.still}
              width={c.width}
              height={c.height}
              alt=""
              loading="eager"
              sizes="112px"
              draggable={false}
              className="h-auto w-full drop-shadow-[0_8px_10px_rgba(91,52,28,0.25)] select-none"
            />
          </div>
          <div className="relative rounded-[1.75rem] border border-[#ead3bd] bg-card p-6 shadow-[0_30px_60px_-36px_rgba(91,52,28,0.55)] sm:p-8">
            <h1 className="font-display text-[1.6rem] leading-tight font-bold tracking-tight text-balance sm:text-[1.9rem]">
              {title}
            </h1>
            {subtitle && <p className="mt-2 text-[17px] leading-snug text-muted-foreground">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
          {below && <div className="mt-6 space-y-2 text-center text-[15px]">{below}</div>}
        </div>
      </div>
    </div>
  );
}
