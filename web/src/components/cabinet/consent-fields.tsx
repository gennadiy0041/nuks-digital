"use client";

import { FileSignature } from "lucide-react";
import { useTranslations } from "next-intl";
import { CheckCard, FieldError, describedBy } from "@/components/cabinet/child-fields";
import { GUARDIAN_MAX } from "@/components/cabinet/child-rules";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CONSENT_TEXT, CONSENT_VERSION, GUARDIAN_RELATIONS } from "@/lib/consent";

export type GuardianRelation = (typeof GUARDIAN_RELATIONS)[number];

export interface ConsentValue {
  guardianName: string;
  relation: GuardianRelation;
  processing: boolean;
  research: boolean;
}

export type ConsentErrors = Partial<Record<"guardianName" | "processing", string>>;

export const EMPTY_CONSENT: ConsentValue = { guardianName: "", relation: "мать", processing: false, research: false };

/** Текст согласия (версионированный, из lib/consent.ts) и поля законного представителя. */
export function ConsentFields({
  value,
  onChange,
  errors,
  idPrefix = "consent",
  relationLabels,
}: {
  value: ConsentValue;
  onChange: (patch: Partial<ConsentValue>) => void;
  errors: ConsentErrors;
  idPrefix?: string;
  /** Подписи «мать / отец / законный представитель» на языке интерфейса (getRelationLabels на сервере). */
  relationLabels?: Record<string, string>;
}) {
  const t = useTranslations("cabinet");
  const id = (s: string) => `${idPrefix}-${s}`;

  return (
    <div className="space-y-6">
      <section aria-labelledby={id("processing-title")} className="rounded-2xl border bg-secondary/40 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <FileSignature className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div className="min-w-0 space-y-2">
            <h3 id={id("processing-title")} className="font-semibold">
              {CONSENT_TEXT.processing.title}
            </h3>
            {CONSENT_TEXT.processing.body.map((p, i) => (
              <p key={i} className="text-sm leading-relaxed text-foreground/85">
                {p}
              </p>
            ))}
            <p className="text-xs text-muted-foreground">{t("consentForm.version", { version: CONSENT_VERSION })}</p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <div className="space-y-2">
          <Label htmlFor={id("guardian")} className="text-[15px]">
            {t("consentForm.guardianLabel")}
          </Label>
          <Input
            id={id("guardian")}
            value={value.guardianName}
            onChange={(e) => onChange({ guardianName: e.target.value })}
            maxLength={GUARDIAN_MAX}
            autoComplete="off"
            aria-invalid={!!errors.guardianName}
            aria-describedby={describedBy(id("guardian-hint"), errors.guardianName && id("guardian-error"))}
            className="h-12 rounded-xl bg-card text-base"
          />
          <p id={id("guardian-hint")} className="text-sm text-muted-foreground">
            {t("consentForm.guardianHint")}
          </p>
          <FieldError id={id("guardian-error")} message={errors.guardianName} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={id("relation")} className="text-[15px]">
            {t("consentForm.relationLabel")}
          </Label>
          <Select value={value.relation} onValueChange={(v) => onChange({ relation: v as GuardianRelation })}>
            <SelectTrigger id={id("relation")} className="h-12 w-full rounded-xl bg-card text-base data-[size=default]:h-12">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {GUARDIAN_RELATIONS.map((r) => (
                <SelectItem key={r} value={r} className="min-h-10">
                  {relationLabels?.[r] ?? r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-2">
        <CheckCard
          id={id("processing")}
          checked={value.processing}
          onChange={(on) => onChange({ processing: on })}
          title={
            <>
              {t("consentForm.processingCheck")} <span className="text-destructive">*</span>
            </>
          }
        />
        <FieldError id={id("processing-error")} message={errors.processing} />
      </div>

      <section aria-labelledby={id("research-title")} className="space-y-3 rounded-2xl border p-4 sm:p-5">
        <h3 id={id("research-title")} className="font-semibold">
          {CONSENT_TEXT.research.title}{" "}
          <span className="text-sm font-normal text-muted-foreground">({t("common.optional")})</span>
        </h3>
        {CONSENT_TEXT.research.body.map((p, i) => (
          <p key={i} className="text-sm leading-relaxed text-foreground/85">
            {p}
          </p>
        ))}
        <CheckCard
          id={id("research")}
          checked={value.research}
          onChange={(on) => onChange({ research: on })}
          title={t("consentForm.researchCheck")}
          description={t("consentForm.researchHint")}
        />
      </section>
    </div>
  );
}

/** Снять ошибки с полей, которые пользователь только что изменил. */
export function clearConsentErrors(errors: ConsentErrors, patch: Partial<ConsentValue>): ConsentErrors {
  const next = { ...errors };
  if ("guardianName" in patch) delete next.guardianName;
  if ("processing" in patch) delete next.processing;
  return next;
}

/** Проверка полей согласия на клиенте (сервер проверяет ещё раз). */
export function validateConsent(value: ConsentValue, t: (key: string) => string): ConsentErrors {
  const errors: ConsentErrors = {};
  if (value.guardianName.trim().length < 2) errors.guardianName = t("consentForm.guardianRequired");
  if (!value.processing) errors.processing = t("consentForm.processingRequired");
  return errors;
}
