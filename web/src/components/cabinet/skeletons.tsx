import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Спокойные скелетоны (без мигания чаще 3 раз в секунду: animate-pulse — 2 с, при reduced-motion — статично). */
export function CardSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("rounded-2xl border bg-card p-5 shadow-sm sm:p-6", className)} aria-hidden>
      <Skeleton className="h-5 w-40 bg-secondary" />
      <Skeleton className="mt-2 h-4 w-64 max-w-full bg-secondary/70" />
      <div className="mt-6 space-y-4">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-11 shrink-0 rounded-full bg-secondary" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2 bg-secondary" />
              <Skeleton className="h-3 w-3/4 bg-secondary/70" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StatsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-hidden>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="rounded-2xl border bg-card p-4 shadow-sm">
          <Skeleton className="h-8 w-14 bg-secondary" />
          <Skeleton className="mt-3 h-4 w-28 bg-secondary/70" />
        </div>
      ))}
    </div>
  );
}

/** Скелетон страницы кабинета: заголовок и карточки. */
export function PageSkeleton({ cards = 2, label }: { cards?: number; label: string }) {
  return (
    <div className="mx-auto max-w-6xl space-y-6" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div aria-hidden>
        <Skeleton className="h-9 w-56 bg-secondary" />
        <Skeleton className="mt-3 h-4 w-80 max-w-full bg-secondary/70" />
      </div>
      {Array.from({ length: cards }, (_, i) => (
        <CardSkeleton key={i} rows={i === 0 ? 4 : 3} />
      ))}
    </div>
  );
}
