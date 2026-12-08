"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { FormAlert } from "@/components/marketing/form-field";
import { buttonPrimary } from "@/components/marketing/ui";
import { cn } from "@/lib/utils";
import { startDemo, type DemoState } from "./actions";

/** Одна главная кнопка: создаёт песочницу и открывает кабинет с туром (/app?tour=1). */
export function DemoButton() {
  const t = useTranslations("marketing.demo");
  const [state, action, pending] = useActionState<DemoState, FormData>(startDemo, {});
  return (
    <form action={action} className="flex flex-col items-center gap-3">
      <button
        type="submit"
        data-testid="demo-start"
        disabled={pending}
        className={cn(buttonPrimary, "min-h-14 w-full rounded-[1.25rem] px-8 text-lg sm:w-auto sm:min-w-72")}
      >
        {pending ? <LoaderCircle className="size-6 animate-spin" aria-hidden /> : null}
        {pending ? t("pending") : t("submit")}
        {!pending && <ArrowRight className="size-6" aria-hidden />}
      </button>
      <p aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
        {pending ? t("pendingHint") : ""}
      </p>
      <FormAlert message={state.ok === false ? state.error : undefined} className="w-full" />
    </form>
  );
}
