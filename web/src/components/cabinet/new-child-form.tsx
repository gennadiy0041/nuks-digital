"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { createChildAction } from "@/app/app/children/new/actions";
import { ProfileFields, clearProfileErrors, type ProfileErrors, type ProfileValue } from "@/components/cabinet/child-fields";
import { isAllowedAge } from "@/components/cabinet/child-rules";
import {
  ConsentFields,
  EMPTY_CONSENT,
  clearConsentErrors,
  validateConsent,
  type ConsentErrors,
  type ConsentValue,
} from "@/components/cabinet/consent-fields";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const EMPTY_PROFILE: ProfileValue = {
  displayName: "",
  birthYear: null,
  birthMonth: null,
  goals: [],
  constraints: [],
  note: "",
  coach: "bear",
};

/** Новый ребёнок в два шага: 1 — профиль (минимум данных), 2 — согласие законного представителя. */
export function NewChildForm({
  today,
  relationLabels,
}: {
  today: { year: number; month: number };
  relationLabels?: Record<string, string>;
}) {
  const t = useTranslations("cabinet");
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [profile, setProfile] = useState<ProfileValue>(EMPTY_PROFILE);
  const [consent, setConsent] = useState<ConsentValue>(EMPTY_CONSENT);
  const [profileErrors, setProfileErrors] = useState<ProfileErrors>({});
  const [consentErrors, setConsentErrors] = useState<ConsentErrors>({});
  const [pending, startTransition] = useTransition();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(step);

  // При смене шага переносим фокус на заголовок шага (для клавиатуры и скринридера).
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    headingRef.current?.focus();
    headingRef.current?.scrollIntoView({ block: "start" });
  }, [step]);

  function validateProfile(): ProfileErrors {
    const errors: ProfileErrors = {};
    if (!profile.displayName.trim()) errors.displayName = t("childForm.nameRequired");
    if (profile.birthYear === null || profile.birthMonth === null) errors.birth = t("childForm.birthRequired");
    else if (!isAllowedAge(profile.birthYear, profile.birthMonth, today)) errors.birth = t("errors.age");
    return errors;
  }

  function focusFirst(selector: string) {
    requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus());
  }

  function goNext() {
    const errors = validateProfile();
    setProfileErrors(errors);
    if (errors.displayName) return focusFirst("#child-name");
    if (errors.birth) return focusFirst("#birth-month");
    setStep(2);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (step === 1) return goNext();
    const errors = validateConsent(consent, t);
    setConsentErrors(errors);
    if (errors.guardianName) return focusFirst("#consent-guardian");
    if (errors.processing) return focusFirst("#consent-processing");
    const { birthYear, birthMonth } = profile;
    if (birthYear === null || birthMonth === null) return setStep(1);

    const name = profile.displayName.trim();
    startTransition(async () => {
      const res = await createChildAction({
        profile: {
          displayName: name,
          birthYear,
          birthMonth,
          goals: profile.goals,
          constraints: profile.constraints,
          note: profile.note,
          coach: profile.coach,
        },
        consent: { guardianName: consent.guardianName.trim(), relation: consent.relation, processing: true, research: consent.research },
      });
      if (res.ok) {
        toast.success(t("newChild.created", { name }));
        router.push(`/app/children/${res.childId}/assessment`);
      } else {
        toast.error(res.error);
      }
    });
  }

  const steps = [
    { n: 1, label: t("newChild.step1") },
    { n: 2, label: t("newChild.step2") },
  ] as const;

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <ol aria-label={t("newChild.steps")} className="flex items-center gap-2 sm:gap-3">
        {steps.map((s, i) => {
          const done = step > s.n;
          const current = step === s.n;
          return (
            <li key={s.n} aria-current={current ? "step" : undefined} className="flex items-center gap-2 sm:gap-3">
              {i > 0 && <span className={cn("h-0.5 w-6 rounded-full sm:w-12", step >= s.n ? "bg-primary" : "bg-border")} aria-hidden />}
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-full text-sm font-bold",
                  current ? "bg-primary text-primary-foreground" : done ? "bg-success-soft text-success" : "bg-secondary text-muted-foreground",
                )}
                aria-hidden
              >
                {done ? <Check className="size-4" /> : s.n}
              </span>
              <span className={cn("text-sm font-medium", current ? "text-foreground" : "text-muted-foreground")}>{s.label}</span>
            </li>
          );
        })}
      </ol>

      <div className="rounded-2xl border bg-card p-5 shadow-sm sm:p-8">
        <h2 ref={headingRef} tabIndex={-1} className="mb-6 scroll-mt-24 font-display text-xl font-bold tracking-tight outline-none">
          <span className="block text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t("newChild.stepOf", { current: step, total: 2 })}
          </span>
          {step === 1 ? t("newChild.step1") : t("newChild.step2")}
        </h2>

        {step === 1 ? (
          <ProfileFields
            value={profile}
            onChange={(patch) => {
              setProfile((p) => ({ ...p, ...patch }));
              setProfileErrors((e) => clearProfileErrors(e, patch));
            }}
            errors={profileErrors}
            today={today}
          />
        ) : (
          <ConsentFields
            value={consent}
            onChange={(patch) => {
              setConsent((c) => ({ ...c, ...patch }));
              setConsentErrors((e) => clearConsentErrors(e, patch));
            }}
            errors={consentErrors}
            relationLabels={relationLabels}
          />
        )}

        <div className="mt-8 flex flex-col-reverse gap-3 border-t pt-6 sm:flex-row sm:items-center sm:justify-between">
          {step === 2 ? (
            <Button type="button" variant="outline" onClick={() => setStep(1)} className="h-12 rounded-xl px-5" disabled={pending}>
              <ArrowLeft className="size-4" aria-hidden />
              {t("newChild.back")}
            </Button>
          ) : (
            <span />
          )}
          {step === 1 ? (
            <Button type="submit" className="h-12 rounded-xl px-6 text-base">
              {t("newChild.next")}
              <ArrowRight className="size-4" aria-hidden />
            </Button>
          ) : (
            <Button type="submit" className="h-12 rounded-xl px-6 text-base" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {pending ? t("newChild.submitting") : t("newChild.submit")}
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
