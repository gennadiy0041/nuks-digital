import { Info } from "lucide-react";

/** Баннер демо-песочницы: вымышленные дети, демонстрационные упражнения, удаление через сутки. */
export function DemoBanner({ hoursLeft }: { hoursLeft?: number | null }) {
  const hours = hoursLeft ?? null;
  return (
    <div role="note" className="border-b border-warning/25 bg-warning-soft text-warning">
      <div className="mx-auto flex max-w-7xl items-start gap-2 px-4 py-2 text-sm font-medium sm:items-center">
        <Info className="mt-0.5 size-4 shrink-0 sm:mt-0" aria-hidden />
        <p>
          Демо: данные детей вымышленные, упражнения демонстрационные и будут заменены авторскими материалами НУКС.
          Система не ставит диагнозов и не является медицинским изделием.
          {hours !== null && <span className="whitespace-nowrap"> Песочница удалится через {hours} ч.</span>}
        </p>
      </div>
    </div>
  );
}
