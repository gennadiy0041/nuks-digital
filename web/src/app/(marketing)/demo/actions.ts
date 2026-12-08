"use server";

import { redirect } from "next/navigation";
import { createDemoAccount, DemoRateLimitError } from "@/lib/auth/accounts";

export type DemoState = { error?: string };

/** Демо в один клик: своя песочница с Амиром, Алиной и Даниялом → кабинет с туром. */
export async function startDemo(_prev: DemoState, _form: FormData): Promise<DemoState> {
  if (process.env.DEMO_ENABLED === "false") return { error: "Демо отключено на этом сервере." };
  try {
    await createDemoAccount();
  } catch (e) {
    if (e instanceof DemoRateLimitError) return { error: e.message };
    console.error("demo: failed", e);
    return { error: "Не удалось создать демо. Попробуйте ещё раз." };
  }
  redirect("/app?tour=1");
}
