"use client";

import { useActionState } from "react";
import { startDemo, type DemoState } from "./actions";

export function DemoButton() {
  const [state, action, pending] = useActionState<DemoState, FormData>(startDemo, {});
  return (
    <form action={action} className="flex flex-col items-center gap-3">
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-12 items-center rounded-xl bg-primary px-6 text-lg font-semibold text-primary-foreground disabled:opacity-70"
      >
        {pending ? "Готовим песочницу…" : "Открыть демо"}
      </button>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
