"use client";

import { useActionState, useRef } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle, LogIn } from "lucide-react";
import { describedBy, FormAlert, FormField, inputClass } from "@/components/marketing/form-field";
import { PasswordInput } from "@/components/marketing/password-input";
import { useFocusFirstInvalid } from "@/components/marketing/use-focus-first-invalid";
import { buttonPrimary } from "@/components/marketing/ui";
import { cn } from "@/lib/utils";
import { signIn, type LoginState } from "./actions";

/** Форма входа. Работает и до гидратации (Server Action через POST), email не теряется при ошибке. */
export function LoginForm({ next }: { next: string | null }) {
  const t = useTranslations("marketing");
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  const errors = state.ok === false ? (state.fieldErrors ?? {}) : {};
  const values = state.ok === false ? (state.values ?? {}) : {};
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstInvalid(formRef, state);
  // Ошибки полей без общей ошибки: role="alert" всё равно сообщает, что форма не отправлена.
  const formError = state.ok === false ? (state.error ?? (Object.keys(errors).length > 0 ? t("auth.checkFields") : undefined)) : undefined;

  return (
    <form ref={formRef} action={action} noValidate className="space-y-5">
      <FormAlert message={formError} />
      {next && <input type="hidden" name="next" value={next} />}

      <FormField id="login-email" label={t("auth.email")} error={errors.email}>
        <input
          id="login-email"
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
          {...describedBy("login-email", { error: errors.email })}
        />
      </FormField>

      <FormField id="login-password" label={t("auth.password")} error={errors.password}>
        <PasswordInput
          id="login-password"
          name="password"
          autoComplete="current-password"
          required
          showLabel={t("auth.showPassword")}
          hideLabel={t("auth.hidePassword")}
          {...describedBy("login-password", { error: errors.password })}
        />
      </FormField>

      <button type="submit" data-testid="login-submit" disabled={pending} className={cn(buttonPrimary, "w-full")}>
        {pending ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <LogIn className="size-5" aria-hidden />}
        {pending ? t("login.pending") : t("login.submit")}
      </button>
    </form>
  );
}
