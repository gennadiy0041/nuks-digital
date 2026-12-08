"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Building2, LoaderCircle, UserRound } from "lucide-react";
import { describedBy, FormAlert, FormField, inputClass } from "@/components/marketing/form-field";
import { PasswordInput } from "@/components/marketing/password-input";
import { useFocusFirstInvalid } from "@/components/marketing/use-focus-first-invalid";
import { buttonPrimary, textLink } from "@/components/marketing/ui";
import { cn } from "@/lib/utils";
import { register, type RegisterState } from "./actions";

type Kind = "center" | "private";

/** Регистрация центра или частного специалиста. Название организации спрашиваем только у центра. */
export function RegisterForm() {
  const t = useTranslations("marketing");
  const [state, action, pending] = useActionState<RegisterState, FormData>(register, {});
  const errors = state.ok === false ? (state.fieldErrors ?? {}) : {};
  const values = state.ok === false ? (state.values ?? {}) : {};
  const [kind, setKind] = useState<Kind>(values.kind === "private" ? "private" : "center");
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstInvalid(formRef, state);
  // Ошибки полей без общей ошибки: role="alert" всё равно сообщает, что форма не отправлена.
  const formError = state.ok === false ? (state.error ?? (Object.keys(errors).length > 0 ? t("auth.checkFields") : undefined)) : undefined;
  const optional = t("optional");
  const kinds = [
    { value: "center" as const, icon: Building2, label: t("register.kindCenter"), hint: t("register.kindCenterHint") },
    { value: "private" as const, icon: UserRound, label: t("register.kindPrivate"), hint: t("register.kindPrivateHint") },
  ];

  return (
    <form ref={formRef} action={action} noValidate className="space-y-5">
      <FormAlert message={formError} />

      <fieldset>
        <legend className="mb-2 text-[15px] font-semibold">{t("register.kind")}</legend>
        <div className="grid grid-cols-2 gap-3">
          {kinds.map(({ value, icon: Icon, label, hint }) => (
            <label
              key={value}
              className="flex min-h-24 cursor-pointer flex-col gap-1 rounded-2xl border-2 border-border bg-card p-3.5 transition-colors hover:border-[#d9b99c] has-[:checked]:border-primary has-[:checked]:bg-peach-soft has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40 sm:p-4"
            >
              <input
                type="radio"
                name="kind"
                value={value}
                defaultChecked={kind === value}
                onChange={() => setKind(value)}
                className="sr-only"
              />
              <Icon className="size-5 text-[#8f4430]" aria-hidden />
              <span className="font-semibold leading-tight">{label}</span>
              <span className="text-sm leading-snug text-muted-foreground">{hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <FormField id="reg-name" label={t("register.name")} error={errors.name}>
        <input
          id="reg-name"
          name="name"
          autoComplete="name"
          required
          maxLength={80}
          defaultValue={values.name}
          className={inputClass}
          {...describedBy("reg-name", { error: errors.name })}
        />
      </FormField>

      {kind === "center" && (
        <FormField id="reg-org" label={t("register.orgName")} error={errors.orgName}>
          <input
            id="reg-org"
            name="orgName"
            autoComplete="organization"
            required
            maxLength={120}
            placeholder={t("register.orgPlaceholder")}
            defaultValue={values.orgName}
            className={inputClass}
            {...describedBy("reg-org", { error: errors.orgName })}
          />
        </FormField>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="reg-city" label={t("register.city")} optionalLabel={optional} error={errors.city}>
          <input
            id="reg-city"
            name="city"
            autoComplete="address-level2"
            maxLength={80}
            defaultValue={values.city}
            className={inputClass}
            {...describedBy("reg-city", { error: errors.city })}
          />
        </FormField>
        <FormField
          id="reg-title"
          label={t("register.jobTitle")}
          optionalLabel={optional}
          hint={t("register.jobTitleHint")}
          error={errors.title}
        >
          <input
            id="reg-title"
            name="title"
            list="reg-title-options"
            autoComplete="organization-title"
            maxLength={80}
            defaultValue={values.title}
            className={inputClass}
            {...describedBy("reg-title", { hint: t("register.jobTitleHint"), error: errors.title })}
          />
          <datalist id="reg-title-options">
            {(t.raw("register.jobTitles") as string[]).map((title) => (
              <option key={title} value={title} />
            ))}
          </datalist>
        </FormField>
      </div>

      <FormField id="reg-email" label={t("auth.email")} error={errors.email}>
        <input
          id="reg-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          placeholder={t("auth.emailPlaceholder")}
          defaultValue={values.email}
          className={inputClass}
          {...describedBy("reg-email", { error: errors.email })}
        />
      </FormField>
      {state.ok === false && state.code === "emailTaken" && (
        <p className="-mt-3 pl-6 text-sm">
          <Link href="/login" className={textLink}>
            {t("register.login")}
          </Link>
        </p>
      )}

      <FormField id="reg-password" label={t("auth.password")} hint={t("register.passwordHint")} error={errors.password}>
        <PasswordInput
          id="reg-password"
          name="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          showLabel={t("auth.showPassword")}
          hideLabel={t("auth.hidePassword")}
          {...describedBy("reg-password", { hint: t("register.passwordHint"), error: errors.password })}
        />
      </FormField>

      <div className="space-y-1.5">
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-secondary/60 p-3.5 text-[15px] leading-snug">
          <input
            type="checkbox"
            name="agree"
            defaultChecked={values.agree === "on"}
            required
            className="mt-0.5 size-5 shrink-0 accent-[#a8533a]"
            {...describedBy("reg-agree", { error: errors.agree })}
          />
          <span>
            {t.rich("register.agree", {
              link: (chunks) => (
                <Link href="/privacy" target="_blank" className={textLink}>
                  {chunks}
                </Link>
              ),
            })}
          </span>
        </label>
        {errors.agree && (
          <p id="reg-agree-error" className="text-sm font-medium text-destructive">
            {errors.agree}
          </p>
        )}
      </div>

      <button type="submit" data-testid="register-submit" disabled={pending} className={cn(buttonPrimary, "w-full")}>
        {pending && <LoaderCircle className="size-5 animate-spin" aria-hidden />}
        {pending ? t("register.pending") : t("register.submit")}
      </button>
    </form>
  );
}
