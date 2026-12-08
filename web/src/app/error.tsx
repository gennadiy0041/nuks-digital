"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";

export default function GlobalRouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("common");
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[60dvh] max-w-xl flex-col items-center justify-center gap-5 px-6 py-16 text-center">
      <h1 className="font-display text-2xl font-bold">{t("errorPage.title")}</h1>
      <p className="text-muted-foreground">{t("errorPage.text")}</p>
      <button
        type="button"
        onClick={reset}
        className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary-hover"
      >
        {t("actions.retry")}
      </button>
    </main>
  );
}
