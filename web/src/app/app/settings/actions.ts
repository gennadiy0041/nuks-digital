"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireAuth } from "@/lib/auth/context";
import { refreshUndecidedPlans } from "@/lib/dal/lessons";
import { settingsInputSchema, updateSettings, type SettingsInput } from "@/lib/dal/settings";

export type SaveSettingsResult = { ok: true } | { ok: false; error: string };

/** Сохранить настройки подбора. Веса нормируются до суммы 1 (итоговый балл остаётся в шкале 0–1). */
export async function saveSettingsAction(input: SettingsInput): Promise<SaveSettingsResult> {
  const ctx = await requireAuth();
  const t = await getTranslations("cabinet");
  const parsed = settingsInputSchema.safeParse(input);
  if (!parsed.success) {
    const pinIssue = parsed.error.issues.some((i) => i.path[0] === "kidExitPin");
    const weightIssue = parsed.error.issues.some((i) => i.path[0] === "weights");
    return {
      ok: false,
      error: pinIssue ? t("settings.pinInvalid") : weightIssue ? t("settings.weightsZero") : t("errors.validation"),
    };
  }
  const w = parsed.data.weights;
  const sum = w.need + w.diff + w.var + w.eng;
  const norm = (x: number) => Math.round((x / sum) * 1000) / 1000;
  await updateSettings(ctx, {
    ...parsed.data,
    target: Math.round(parsed.data.target * 100) / 100,
    weights: { need: norm(w.need), diff: norm(w.diff), var: norm(w.var), eng: norm(w.eng) },
  });
  // Не начатые планы без решений специалиста пересобираются по новым весам и лимиту — иначе «Занятия на сегодня» устареют.
  await refreshUndecidedPlans(ctx);
  revalidatePath("/app", "layout");
  return { ok: true };
}
