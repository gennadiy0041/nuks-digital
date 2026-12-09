"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  CONSTRAINTS,
  GOALS,
  constraintName,
  constraintSource,
  goalName,
  type CoachKey,
  type ConstraintKey,
  type GoalKey,
} from "@nuks/engine";
import { CoachImage } from "@/components/coach-image";
import { NAME_MAX, NOTE_MAX, ageParts, birthYearOptions } from "@/components/cabinet/child-rules";
import { toLang } from "@/components/lesson/format";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { COACHES, COACH_KEYS, coachName } from "@/lib/coaches";
import { cn } from "@/lib/utils";

export interface ProfileValue {
  displayName: string;
  birthYear: number | null;
  birthMonth: number | null;
  goals: GoalKey[];
  constraints: ConstraintKey[];
  note: string;
  coach: CoachKey;
}

export type ProfileErrors = Partial<Record<"displayName" | "birth", string>>;

/** Снять ошибки с полей, которые пользователь только что изменил. */
export function clearProfileErrors(errors: ProfileErrors, patch: Partial<ProfileValue>): ProfileErrors {
  const next = { ...errors };
  if ("displayName" in patch) delete next.displayName;
  if ("birthYear" in patch || "birthMonth" in patch) delete next.birth;
  return next;
}

/** Значение для aria-describedby из нескольких id (пустые пропускаются). */
export function describedBy(...ids: (string | false | null | undefined)[]): string | undefined {
  const v = ids.filter(Boolean).join(" ");
  return v || undefined;
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm font-medium text-destructive">
      {message}
    </p>
  );
}

/** Карточка-флажок: крупная зона нажатия (≥ 44 px), заголовок и пояснение. */
export function CheckCard({
  id,
  checked,
  onChange,
  title,
  description,
  disabled,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border-2 px-3.5 py-3 transition-colors",
        checked ? "border-primary bg-peach-soft/70" : "border-border bg-background hover:border-primary/40",
        disabled && "cursor-not-allowed opacity-60",
      )}
    >
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(v) => onChange(v === true)}
        disabled={disabled}
        className="mt-0.5 size-5 rounded-md border-2 bg-card"
      />
      <span className="min-w-0">
        <span className="block text-[15px] leading-snug font-medium">{title}</span>
        {description && <span className="mt-0.5 block text-xs text-muted-foreground">{description}</span>}
      </span>
    </label>
  );
}

function toggle<T extends string>(list: T[], key: T, on: boolean): T[] {
  return on ? (list.includes(key) ? list : [...list, key]) : list.filter((k) => k !== key);
}

/** Поля профиля ребёнка (создание и редактирование): минимум данных, без диагнозов. */
export function ProfileFields({
  value,
  onChange,
  errors,
  today,
  disabled = false,
}: {
  value: ProfileValue;
  onChange: (patch: Partial<ProfileValue>) => void;
  errors: ProfileErrors;
  today: { year: number; month: number };
  disabled?: boolean;
}) {
  const t = useTranslations("cabinet");
  const locale = useLocale();
  const lang = toLang(locale);
  const years = birthYearOptions(today);
  // Год рождения из профиля может выйти за список (ребёнок подрос) — показываем его тоже.
  if (value.birthYear !== null && !years.includes(value.birthYear)) years.push(value.birthYear);
  const age = value.birthYear !== null && value.birthMonth !== null ? ageParts(value.birthYear, value.birthMonth, today) : null;

  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <Label htmlFor="child-name" className="text-[15px]">
          {t("childForm.nameLabel")}
        </Label>
        <Input
          id="child-name"
          value={value.displayName}
          onChange={(e) => onChange({ displayName: e.target.value })}
          maxLength={NAME_MAX}
          autoComplete="off"
          disabled={disabled}
          aria-invalid={!!errors.displayName}
          aria-describedby={describedBy("child-name-hint", errors.displayName && "child-name-error")}
          className="h-12 max-w-md rounded-xl bg-card text-base"
        />
        <p id="child-name-hint" className="text-sm text-muted-foreground">
          {t("childForm.nameHint")}
        </p>
        <FieldError id="child-name-error" message={errors.displayName} />
      </div>

      <fieldset className="space-y-2" aria-describedby={describedBy("birth-hint", errors.birth && "birth-error")}>
        <legend className="mb-2 text-[15px] font-medium">{t("childForm.birthLabel")}</legend>
        <div className="flex flex-wrap gap-3">
          <div className="w-44">
            <Label htmlFor="birth-month" className="sr-only">
              {t("childForm.monthLabel")}
            </Label>
            <Select
              value={value.birthMonth ? String(value.birthMonth) : ""}
              onValueChange={(v) => onChange({ birthMonth: Number(v) })}
              disabled={disabled}
            >
              <SelectTrigger id="birth-month" aria-invalid={!!errors.birth} className="h-12 w-full rounded-xl bg-card text-base data-[size=default]:h-12">
                <SelectValue placeholder={t("childForm.monthPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <SelectItem key={m} value={String(m)} className="min-h-10">
                    {t(`childForm.months.${m}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-32">
            <Label htmlFor="birth-year" className="sr-only">
              {t("childForm.yearLabel")}
            </Label>
            <Select
              value={value.birthYear ? String(value.birthYear) : ""}
              onValueChange={(v) => onChange({ birthYear: Number(v) })}
              disabled={disabled}
            >
              <SelectTrigger id="birth-year" aria-invalid={!!errors.birth} className="h-12 w-full rounded-xl bg-card text-base data-[size=default]:h-12">
                <SelectValue placeholder={t("childForm.yearPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y} value={String(y)} className="min-h-10">
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {age && (
            <p className="flex min-h-12 items-center rounded-xl bg-secondary/60 px-3 text-sm font-medium" aria-live="polite">
              {t("childForm.agePreview", {
                age:
                  age.months === 0
                    ? t("childForm.ageYears", { years: age.years })
                    : t("childForm.ageYearsMonths", { years: age.years, months: age.months }),
              })}
            </p>
          )}
        </div>
        <p id="birth-hint" className="text-sm text-muted-foreground">
          {t("childForm.birthHint")}
        </p>
        <FieldError id="birth-error" message={errors.birth} />
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-[15px] font-medium">{t("childForm.goalsLabel")}</legend>
        <p className="-mt-1 text-sm text-muted-foreground">{t("childForm.goalsHint")}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {GOALS.map((g) => (
            <CheckCard
              key={g.key}
              id={`goal-${g.key}`}
              checked={value.goals.includes(g.key)}
              onChange={(on) => onChange({ goals: toggle(value.goals, g.key, on) })}
              title={goalName(g.key, lang)}
              disabled={disabled}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-[15px] font-medium">{t("childForm.constraintsLabel")}</legend>
        <p className="-mt-1 text-sm text-muted-foreground">{t("childForm.constraintsHint")}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {CONSTRAINTS.map((c) => (
            <CheckCard
              key={c.key}
              id={`constraint-${c.key}`}
              checked={value.constraints.includes(c.key)}
              onChange={(on) => onChange({ constraints: toggle(value.constraints, c.key, on) })}
              title={constraintName(c.key, lang)}
              description={constraintSource(c.key, lang)}
              disabled={disabled}
            />
          ))}
        </div>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="child-note" className="text-[15px]">
          {t("childForm.noteLabel")} <span className="font-normal text-muted-foreground">({t("common.optional")})</span>
        </Label>
        <Textarea
          id="child-note"
          value={value.note}
          onChange={(e) => onChange({ note: e.target.value })}
          maxLength={NOTE_MAX}
          rows={3}
          disabled={disabled}
          aria-describedby="child-note-hint"
          className="max-w-2xl rounded-xl bg-card text-base"
        />
        <p id="child-note-hint" className="flex max-w-2xl justify-between gap-3 text-sm text-muted-foreground">
          <span>{t("childForm.noteHint")}</span>
          <span className="shrink-0 tabular-nums">{t("childForm.noteCounter", { count: value.note.length, max: NOTE_MAX })}</span>
        </p>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-[15px] font-medium">{t("childForm.coachLabel")}</legend>
        <p className="-mt-1 text-sm text-muted-foreground">{t("childForm.coachHint")}</p>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {COACH_KEYS.map((key) => {
            const coach = COACHES[key];
            const checked = value.coach === key;
            return (
              <label
                key={key}
                className={cn(
                  "flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-2xl border-2 px-0.5 pt-2 pb-2.5 text-center transition-colors",
                  "has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-offset-2",
                  checked ? "border-primary bg-peach-soft/70" : "border-transparent hover:border-primary/30",
                  disabled && "cursor-not-allowed opacity-60",
                )}
              >
                <input
                  type="radio"
                  name="coach"
                  value={key}
                  checked={checked}
                  onChange={() => onChange({ coach: key })}
                  disabled={disabled}
                  className="sr-only"
                />
                <span
                  className="flex size-14 items-end justify-center overflow-hidden rounded-full sm:size-16"
                  style={{ backgroundColor: coach.soft }}
                  aria-hidden
                >
                  <CoachImage coach={key} variant="avatar" alt="" sizes="64px" className="h-[115%] w-[115%] max-w-none translate-y-[8%] object-cover object-top" />
                </span>
                <span className="max-w-full text-[11px] leading-tight font-medium tracking-tight hyphens-auto sm:text-xs">
                  {coachName(key, locale)}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
