import { DemoContentBadge } from "@/components/ai-badge";
import { cn } from "@/lib/utils";

/**
 * Метка «демо» с контрастом AA. Общий DemoContentBadge рисует text-warning на bg-warning-soft (≈ 3:1 для 12 px);
 * пока это не исправлено в components/ai-badge.tsx, в кабинете текст метки темнее (≈ 5:1).
 */
export function DemoBadge({ className }: { className?: string }) {
  return <DemoContentBadge className={cn("text-muted-foreground", className)} />;
}
