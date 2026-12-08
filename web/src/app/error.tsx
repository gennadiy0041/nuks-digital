"use client";

import { useEffect } from "react";

export default function GlobalRouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[60dvh] max-w-xl flex-col items-center justify-center gap-5 px-6 py-16 text-center">
      <h1 className="font-display text-2xl font-bold">Что-то пошло не так</h1>
      <p className="text-muted-foreground">
        Мы уже записали ошибку. Попробуйте ещё раз — данные, которые вы ввели раньше, сохранены.
      </p>
      <button
        type="button"
        onClick={reset}
        className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground"
      >
        Попробовать ещё раз
      </button>
    </main>
  );
}
