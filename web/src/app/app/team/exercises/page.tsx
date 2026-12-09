import type { Metadata } from "next";
import { House, Info, ShieldAlert } from "lucide-react";
import { exerciseText, type Category } from "@nuks/engine";
import { DemoBadge } from "@/components/cabinet/demo-badge";
import { ChildAvatar } from "@/components/cabinet/child-avatar";
import { toLang } from "@/components/lesson/format";
import { HomeSafeSwitch } from "@/components/team/home-safe-switch";
import { getTeamT } from "@/components/team/intl";
import { getAppLocale } from "@/i18n/locale";
import { TeamHeader } from "@/components/team/team-header";
import { requireHead } from "@/lib/auth/context";
import { coachForExercise } from "@/lib/coaches";
import { HOME_CANDIDATES, listHomeSafeSettings } from "@/lib/dal/team";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTeamT("meta");
  return { title: t("exercises") };
}

const GROUPS: Category[] = ["neuro", "cognitive", "finish"];
/** Строка каталога «Не требуется» — показываем как «Без инвентаря». */
const NO_EQUIPMENT = new Set(["Не требуется", "—", ""]);

/**
 * «Упражнения для дома»: решение центра, какие упражнения каталога можно давать семьям (по умолчанию — ни одного).
 * Решают специалисты центра, сверяясь с методикой; каталог — демо. КС в списке нет.
 */
export default async function HomeExercisesPage() {
  const ctx = await requireHead();
  const t = await getTeamT();
  const locale = await getAppLocale();
  const lang = toLang(locale);
  const now = new Date();
  const states = await listHomeSafeSettings(ctx);
  const allowed = [...states.values()].filter((s) => s.homeSafe).length;

  return (
    <>
      <TeamHeader area={t("area")} orgName={ctx.org.name} title={t("exercises.title")} description={t("exercises.subtitle")} />

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="flex items-start gap-3 rounded-2xl border border-warning/30 bg-warning-soft p-4">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <div className="space-y-1 text-sm">
            <p className="font-semibold text-foreground">{t("exercises.decisionTitle")}</p>
            <p className="text-foreground/85">{t("exercises.decision")}</p>
          </div>
        </div>
        <div className="flex items-start gap-3 rounded-2xl border bg-card p-4">
          <Info className="mt-0.5 size-5 shrink-0 text-denim" aria-hidden />
          <div className="space-y-1 text-sm">
            <p className="font-semibold" data-testid="team-home-safe-count">
              {t("exercises.allowed", { count: allowed, total: HOME_CANDIDATES.length })}
            </p>
            <p className="text-muted-foreground">{t("exercises.demoNote")}</p>
          </div>
        </div>
      </div>

      {GROUPS.map((group) => {
        const list = HOME_CANDIDATES.filter((ex) => ex.category === group);
        if (list.length === 0) return null;
        return (
          <section key={group} aria-labelledby={`group-${group}`} className="rounded-2xl border bg-card shadow-sm">
            <h2 id={`group-${group}`} className="border-b px-4 py-3.5 text-lg font-semibold sm:px-6">
              {t(`exercises.groups.${group}`)}
            </h2>
            <ul className="divide-y">
              {list.map((ex) => {
                const text = exerciseText(ex, lang);
                const state = states.get(ex.id);
                const coach = coachForExercise(ex.id);
                const equipment = NO_EQUIPMENT.has(ex.equipment.trim())
                  ? t("exercises.noEquipment")
                  : t("exercises.equipment", { value: text.equipment });
                const risky = { high: ex.intensity === "high", vestibular: ex.vestibular };
                const meta = state && (state.activeTasks > 0 || state.updatedAt) ? state : null;
                return (
                  <li
                    key={ex.id}
                    data-testid="team-home-exercise"
                    data-exercise-id={ex.id}
                    className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <ChildAvatar coach={coach.key} size={52} />
                      <div className="min-w-0 space-y-1.5">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-semibold">{text.name}</span>
                          <DemoBadge />
                        </p>
                        <ul className="flex flex-wrap gap-1.5 text-xs" aria-label={text.name}>
                          {ex.intensity !== "none" && (
                            <li
                              className={cn(
                                "rounded-full border px-2.5 py-1 font-medium",
                                ex.intensity === "high" ? "border-warning/40 bg-warning-soft text-warning" : "bg-secondary/60",
                              )}
                            >
                              {t(`exercises.intensity.${ex.intensity}`)}
                            </li>
                          )}
                          {ex.vestibular && (
                            <li className="rounded-full border border-warning/40 bg-warning-soft px-2.5 py-1 font-medium text-warning">
                              {t("exercises.vestibular")}
                            </li>
                          )}
                          <li className="rounded-full border bg-secondary/60 px-2.5 py-1 font-medium">{equipment}</li>
                          <li className="rounded-full border bg-secondary/60 px-2.5 py-1 font-medium">
                            {t("exercises.age", { from: ex.age[0], to: ex.age[1] })}
                          </li>
                          <li className="rounded-full border bg-secondary/60 px-2.5 py-1 font-medium">
                            {t("exercises.duration", { min: ex.durationMin })}
                          </li>
                        </ul>
                        {meta && (
                          <p className="text-xs text-muted-foreground">
                            {meta.activeTasks > 0 && (
                              <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
                                <House className="size-3.5" aria-hidden />
                                {t("exercises.activeTasks", { count: meta.activeTasks })}
                              </span>
                            )}
                            {meta.activeTasks > 0 && meta.updatedAt && " · "}
                            {meta.updatedAt &&
                              t("exercises.changed", {
                                date: formatDate(meta.updatedAt, { locale, now }),
                                name: meta.updatedByName ?? t("common.unknownPerson"),
                              })}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 sm:pl-4">
                      <HomeSafeSwitch
                        exerciseId={ex.id}
                        name={text.name}
                        homeSafe={state?.homeSafe ?? false}
                        risky={risky}
                        activeTasks={state?.activeTasks ?? 0}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      <p className="text-sm text-muted-foreground">{t("exercises.manualNote")}</p>
    </>
  );
}
