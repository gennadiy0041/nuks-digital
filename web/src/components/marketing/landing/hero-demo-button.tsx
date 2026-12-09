"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { startDemo, type DemoState } from "@/app/(marketing)/demo/actions";
import { FormAlert } from "@/components/marketing/form-field";
import { cn } from "@/lib/utils";
import { buttonPrimary } from "../ui";

/**
 * Главная кнопка первого экрана: сразу создаёт демо-песочницу и открывает кабинет с туром (тот же startDemo,
 * что на /demo) — для жюри демо открывается в один клик с лендинга, без промежуточной страницы.
 */
export function HeroDemoButton({ label }: { label: string }) {
  const t = useTranslations("marketing.demo");
  const [state, action, pending] = useActionState<DemoState, FormData>(startDemo, {});
  return (
    <form action={action} className="contents">
      <button type="submit" data-testid="hero-demo-start" disabled={pending} className={cn(buttonPrimary, "disabled:opacity-80")}>
        {pending ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : null}
        {pending ? t("pending") : label}
        {!pending && <ArrowRight className="size-5" aria-hidden />}
      </button>
      {state.ok === false ? <FormAlert message={state.error} className="w-full sm:basis-full" /> : null}
    </form>
  );
}
