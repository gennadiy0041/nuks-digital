"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { CoachImage } from "@/components/coach-image";
import { Button } from "@/components/ui/button";

/**
 * Ошибка внутри кабинета: оболочка (меню, баннер) остаётся, страница предлагает повторить.
 * Без технических подробностей — только код для поддержки (digest), если он есть.
 */
export default function CabinetError({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}) {
  const t = useTranslations("cabinet");
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-5 rounded-3xl border bg-card px-6 py-10 text-center shadow-sm sm:px-10">
      <div className="w-28" aria-hidden>
        <CoachImage coach="turtle" alt="" sizes="112px" />
      </div>
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-bold tracking-tight">{t("errors.boundaryTitle")}</h1>
        <p className="text-muted-foreground">{t("errors.boundaryText")}</p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="button" className="h-11 rounded-xl px-5" onClick={() => (retry ?? reset)?.()}>
          <RotateCcw className="size-4" aria-hidden />
          {t("errors.boundaryRetry")}
        </Button>
        <Button asChild variant="outline" className="h-11 rounded-xl px-5">
          <Link href="/app">{t("errors.boundaryHome")}</Link>
        </Button>
      </div>
      {digest && <p className="text-xs text-muted-foreground">{t("errors.boundaryCode", { digest })}</p>}
    </div>
  );
}
