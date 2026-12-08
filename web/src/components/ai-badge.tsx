import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** Обязательная плашка у всего, что предложил AI-модуль. Решение всегда за специалистом. */
export function AiBadge({ className, label }: { className?: string; label?: string }) {
  const t = useTranslations("common");
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-ai-soft px-3 py-1 text-sm font-medium text-ai",
        className,
      )}
    >
      <Sparkles className="size-4 shrink-0" aria-hidden />
      {label ?? t("aiBadge")}
    </span>
  );
}

/** Метка демо-контента: упражнения и чек-лист — демонстрационные, требуют проверки авторами методики. */
export function DemoContentBadge({ className }: { className?: string }) {
  const t = useTranslations("common");
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-warning/30 bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning",
        className,
      )}
      title={t("demoContentTitle")}
    >
      {t("demoLabel")}
    </span>
  );
}
