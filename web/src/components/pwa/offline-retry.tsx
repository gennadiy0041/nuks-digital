"use client";

import { RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useSyncExternalStore } from "react";

function subscribe(fn: () => void) {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
}

/**
 * Страница «нет связи» показывается вместо той, что не открылась (адрес в строке — прежний), поэтому
 * перезагрузка открывает именно её. Связь вернулась (событие online) — перезагружаем сами.
 */
export function OfflineRetry() {
  const t = useTranslations("pwa.offline");
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

  useEffect(() => {
    const reload = () => window.location.reload();
    window.addEventListener("online", reload);
    return () => window.removeEventListener("online", reload);
  }, []);

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        data-testid="offline-retry"
        onClick={() => window.location.reload()}
        className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary px-6 text-base font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <RotateCw className="size-5" aria-hidden />
        {t("retry")}
      </button>
      <p role="status" className="min-h-6 text-sm text-muted-foreground">
        {online ? "" : t("waiting")}
      </p>
    </div>
  );
}
