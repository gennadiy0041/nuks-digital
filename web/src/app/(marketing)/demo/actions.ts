"use server";

import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createDemoAccount, DemoRateLimitError } from "@/lib/auth/accounts";

export type DemoState = { ok?: undefined } | { ok: false; error: string };

/** Демо в один клик: своя песочница с Амиром, Алиной и Даниялом → кабинет с туром. */
export async function startDemo(): Promise<DemoState> {
  const t = await getTranslations("marketing.demo.errors");
  if (process.env.DEMO_ENABLED === "false") return { ok: false, error: t("disabled") };
  try {
    await createDemoAccount();
  } catch (e) {
    if (e instanceof DemoRateLimitError) return { ok: false, error: t("rateLimited") };
    console.error("demo: failed", e);
    return { ok: false, error: t("generic") };
  }
  redirect("/app?tour=1");
}
