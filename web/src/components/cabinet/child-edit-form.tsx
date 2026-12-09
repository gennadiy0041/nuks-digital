"use client";

import { useState, useTransition } from "react";
import { Loader2, Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { CATALOG, domainName, domainsByWeight, exerciseText, manualCardText, type Category } from "@nuks/engine";
import { updateChildAction } from "@/app/app/children/[id]/edit/actions";
import { DemoBadge } from "@/components/cabinet/demo-badge";
import { CheckCard, ProfileFields, clearProfileErrors, type ProfileErrors, type ProfileValue } from "@/components/cabinet/child-fields";
import { isAllowedAge } from "@/components/cabinet/child-rules";
import { toLang } from "@/components/lesson/format";
import { Button } from "@/components/ui/button";

const GROUPS: Category[] = ["neuro", "cognitive", "finish"];
const MANUAL = CATALOG.find((ex) => ex.manual);

/** Редактирование профиля и списка исключённых упражнений (одна форма, одно сохранение). */
export function ChildEditForm({
  childId,
  initial,
  initialBlocked,
  today,
  disabled,
}: {
  childId: string;
  initial: ProfileValue;
  initialBlocked: string[];
  today: { year: number; month: number };
  disabled: boolean;
}) {
  const t = useTranslations("cabinet");
  const lang = toLang(useLocale());
  const [profile, setProfile] = useState<ProfileValue>(initial);
  const [blocked, setBlocked] = useState<string[]>(initialBlocked);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [pending, startTransition] = useTransition();

  function toggleBlocked(id: string, on: boolean) {
    setBlocked((b) => (on ? (b.includes(id) ? b : [...b, id]) : b.filter((x) => x !== id)));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (disabled || pending) return;
    const next: ProfileErrors = {};
    if (!profile.displayName.trim()) next.displayName = t("childForm.nameRequired");
    const { birthYear, birthMonth } = profile;
    if (birthYear === null || birthMonth === null) next.birth = t("childForm.birthRequired");
    else if (
      (birthYear !== initial.birthYear || birthMonth !== initial.birthMonth) &&
      !isAllowedAge(birthYear, birthMonth, today)
    ) {
      next.birth = t("errors.age");
    }
    setErrors(next);
    if (next.displayName || next.birth || birthYear === null || birthMonth === null) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>(next.displayName ? "#child-name" : "#birth-month")?.focus());
      return;
    }
    startTransition(async () => {
      const res = await updateChildAction(childId, {
        displayName: profile.displayName.trim(),
        birthYear,
        birthMonth,
        goals: profile.goals,
        constraints: profile.constraints,
        note: profile.note,
        coach: profile.coach,
        blocked,
      });
      if (res.ok) {
        toast.success(res.changed > 0 ? t("edit.saved") : t("edit.nothingChanged"));
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <section aria-labelledby="edit-profile-title" className="rounded-2xl border bg-card p-5 shadow-sm sm:p-7">
        <h2 id="edit-profile-title" className="mb-6 text-lg font-semibold">
          {t("edit.profileTitle")}
        </h2>
        <ProfileFields
          value={profile}
          onChange={(patch) => {
            setProfile((p) => ({ ...p, ...patch }));
            setErrors((e) => clearProfileErrors(e, patch));
          }}
          errors={errors}
          today={today}
          disabled={disabled}
        />
      </section>

      <section id="blocked" aria-labelledby="edit-blocked-title" className="scroll-mt-24 rounded-2xl border bg-card p-5 shadow-sm sm:p-7">
        <div className="mb-5 space-y-1">
          <h2 id="edit-blocked-title" className="text-lg font-semibold">
            {t("edit.blockedTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("edit.blockedText")}</p>
          <p className="text-sm font-medium" aria-live="polite">
            {t("edit.blockedCount", { count: blocked.length })}
          </p>
        </div>

        <div className="space-y-6">
          {GROUPS.map((cat) => {
            const items = CATALOG.filter((ex) => ex.category === cat && !ex.manual);
            if (items.length === 0) return null;
            return (
              <fieldset key={cat} className="space-y-2">
                <legend className="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                  {t(`edit.categories.${cat}`)}
                </legend>
                <div className="grid gap-2 md:grid-cols-2">
                  {items.map((ex) => {
                    const name = exerciseText(ex, lang).name;
                    return (
                      <CheckCard
                        key={ex.id}
                        id={`block-${ex.id}`}
                        checked={blocked.includes(ex.id)}
                        onChange={(on) => toggleBlocked(ex.id, on)}
                        disabled={disabled}
                        title={
                          <>
                            {name} <DemoBadge className="ml-1 align-[0.1em]" />
                          </>
                        }
                        description={[
                          t("edit.minutes", { count: ex.durationMin }),
                          t("edit.difficulty", { value: ex.difficulty }),
                          domainsByWeight(ex)
                            .slice(0, 2)
                            .map((d) => domainName(d, lang, true))
                            .join(", "),
                        ].join(" · ")}
                      />
                    );
                  })}
                </div>
              </fieldset>
            );
          })}

          {MANUAL && (
            <div className="flex items-start gap-3 rounded-xl border-2 border-dashed bg-muted/50 px-4 py-3.5" aria-disabled="true">
              <Lock className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 space-y-1">
                <p className="flex flex-wrap items-center gap-2 text-[15px] font-medium">
                  {exerciseText(MANUAL, lang).name}
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    {t("edit.manualTitle")}
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">{manualCardText(lang)}</p>
                <p className="text-xs font-medium text-muted-foreground">{t("edit.manualLocked")}</p>
              </div>
            </div>
          )}
        </div>
      </section>

      {!disabled && (
        <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.75rem)] z-20 lg:bottom-4">
          <div className="flex items-center justify-end gap-3 rounded-2xl border bg-card/95 p-3 shadow-lg backdrop-blur sm:p-4">
            <Button type="submit" className="h-12 w-full rounded-xl px-6 text-base sm:w-auto" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {pending ? t("common.saving") : t("edit.save")}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
