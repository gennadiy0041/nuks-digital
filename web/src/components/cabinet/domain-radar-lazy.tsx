"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

/** Заглушка того же размера, что и радар с подписью: страница не прыгает, когда график догружается. */
function RadarPlaceholder() {
  return (
    <div className="w-full" aria-hidden>
      <div className="mx-auto flex aspect-[6/5] w-full max-w-[380px] items-center justify-center">
        <Skeleton className="aspect-square w-3/5 rounded-full bg-secondary/70" />
      </div>
      <div className="mt-1 h-4" />
    </div>
  );
}

/**
 * Радар профиля без Recharts в начальной загрузке страницы (~130 КБ gz): библиотека подгружается после того,
 * как профиль уже показан и работает. Те же уровни с числами — в полосах рядом (доступное представление).
 */
export const DomainRadarLazy = dynamic(() => import("./domain-radar").then((m) => m.DomainRadar), {
  ssr: false,
  loading: RadarPlaceholder,
});
