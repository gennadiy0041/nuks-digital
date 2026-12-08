import Link from "next/link";
import { Compass, Info } from "lucide-react";

/** Баннер демо-песочницы: вымышленные дети, демонстрационные упражнения, удаление через сутки. */
export function DemoBanner({ hoursLeft }: { hoursLeft?: number | null }) {
  const hours = hoursLeft ?? null;
  return (
    <div role="note" className="border-b border-warning/25 bg-warning-soft text-warning">
      <div className="mx-auto flex max-w-7xl flex-wrap items-start gap-x-4 gap-y-1 px-4 py-2 text-sm font-medium sm:items-center">
        <p className="flex min-w-0 flex-1 items-start gap-2 sm:items-center">
          <Info className="mt-0.5 size-4 shrink-0 sm:mt-0" aria-hidden />
          <span>
            Демо: данные детей вымышленные, упражнения демонстрационные и будут заменены авторскими материалами НУКС.
            Система не ставит диагнозов и не является медицинским изделием.
            {hours !== null && <span className="whitespace-nowrap"> Песочница удалится через {hours} ч.</span>}
          </span>
        </p>
        <Link
          href="/app?tour=1"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 font-semibold underline-offset-4 hover:underline"
        >
          <Compass className="size-4" aria-hidden />
          Пройти тур
        </Link>
      </div>
    </div>
  );
}
