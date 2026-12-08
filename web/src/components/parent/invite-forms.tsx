"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { CircleAlert, Loader2, LogIn, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  signInAndAcceptAction,
  signUpAndAcceptAction,
  type InviteFormState,
} from "@/app/invite/parent/[token]/actions";
import { FormAlert, FormField, describedBy, inputClass } from "@/components/marketing/form-field";
import { PasswordInput } from "@/components/marketing/password-input";
import { PARENT_NAME_MAX, PASSWORD_MAX, PASSWORD_MIN } from "@/components/parent/rules";
import { Checkbox } from "@/components/ui/checkbox";

const INITIAL: InviteFormState = {};

/** Фокус на первое поле с ошибкой (или на общую ошибку формы) после ответа сервера. */
function useFocusFirstError(state: InviteFormState, form: React.RefObject<HTMLFormElement | null>) {
  useEffect(() => {
    if (state.ok !== false) return;
    const el = form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
    el?.focus?.();
  }, [state, form]);
}

/**
 * Формы страницы приглашения: «Создать вход» (имя, email, пароль, согласие с политикой) или «Войти» в существующий
 * аккаунт. Обе сразу принимают приглашение. Если email уже зарегистрирован — переключаемся на вход с этим email.
 */
export function InviteAuthForms({ token }: { token: string }) {
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [email, setEmail] = useState("");
  const t = useTranslations("parent.invite");
  return (
    <div className="space-y-5">
      {mode === "signup" ? (
        <SignUpForm
          token={token}
          onEmailTaken={(value) => {
            setEmail(value);
            setMode("signin");
          }}
        />
      ) : (
        <SignInForm token={token} initialEmail={email} />
      )}
      <p className="text-center text-[15px]">
        {mode === "signup" ? t("haveAccount") : t("noAccount")}{" "}
        <button
          type="button"
          onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
          className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 hover:text-primary-hover"
        >
          {mode === "signup" ? t("switchToSignIn") : t("switchToSignUp")}
        </button>
      </p>
    </div>
  );
}

function SignUpForm({ token, onEmailTaken }: { token: string; onEmailTaken: (email: string) => void }) {
  const t = useTranslations("parent.invite");
  const bound = useMemo(() => signUpAndAcceptAction.bind(null, token), [token]);
  const [state, action, pending] = useActionState(bound, INITIAL);
  const [agree, setAgree] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(state, formRef);
  const errors = state.ok === false ? (state.fieldErrors ?? {}) : {};
  const values = state.ok === false ? (state.values ?? {}) : {};
  const taken = state.ok === false && state.code === "emailTaken";

  return (
    <form ref={formRef} action={action} noValidate className="space-y-4" aria-labelledby="invite-signup-title">
      <h2 id="invite-signup-title" className="font-display text-lg font-bold tracking-tight">
        {t("createTitle")}
      </h2>
      <FormAlert message={state.ok === false ? state.error : undefined} />

      <FormField id="invite-name" label={t("name")} hint={t("nameHint")} error={errors.name}>
        <input
          id="invite-name"
          name="name"
          autoComplete="name"
          required
          maxLength={PARENT_NAME_MAX}
          defaultValue={values.name}
          className={inputClass}
          {...describedBy("invite-name", { hint: t("nameHint"), error: errors.name })}
        />
      </FormField>

      <FormField id="invite-email" label={t("email")} error={errors.email}>
        <input
          id="invite-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          maxLength={254}
          defaultValue={values.email}
          className={inputClass}
          {...describedBy("invite-email", { error: errors.email })}
        />
      </FormField>
      {taken && (
        <button
          type="button"
          onClick={() => onEmailTaken(values.email ?? "")}
          className="-mt-2 inline-flex min-h-11 items-center text-[15px] font-semibold text-primary underline underline-offset-4"
        >
          {t("switchToSignIn")}
        </button>
      )}

      <FormField id="invite-password" label={t("password")} hint={t("passwordHint", { min: PASSWORD_MIN })} error={errors.password}>
        <PasswordInput
          id="invite-password"
          name="password"
          autoComplete="new-password"
          required
          minLength={PASSWORD_MIN}
          maxLength={PASSWORD_MAX}
          showLabel={t("showPassword")}
          hideLabel={t("hidePassword")}
          {...describedBy("invite-password", { hint: t("passwordHint", { min: PASSWORD_MIN }), error: errors.password })}
        />
      </FormField>

      <div className="space-y-1.5">
        <label
          htmlFor="invite-agree"
          className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border-2 border-border bg-background px-3.5 py-3 has-[[aria-invalid=true]]:border-destructive/60"
        >
          <Checkbox
            id="invite-agree"
            name="agree"
            value="on"
            checked={agree}
            onCheckedChange={(v) => setAgree(v === true)}
            aria-invalid={errors.agree ? true : undefined}
            aria-describedby={errors.agree ? "invite-agree-error" : undefined}
            className="mt-0.5 size-5 rounded-[6px] border-2 bg-card"
          />
          <span className="text-[15px] leading-snug">
            {t.rich("agree", {
              link: (chunks) => (
                <a
                  href="/privacy"
                  target="_blank"
                  rel="noopener"
                  className="font-semibold text-primary underline underline-offset-4"
                >
                  {chunks}
                </a>
              ),
            })}
          </span>
        </label>
        {errors.agree && (
          <p id="invite-agree-error" className="flex items-start gap-1.5 text-sm font-medium text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {errors.agree}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-3 text-base font-semibold text-primary-foreground shadow-[0_10px_24px_-14px_rgba(168,83,58,0.9)] transition-colors hover:bg-primary-hover disabled:opacity-70"
      >
        {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <UserPlus className="size-5" aria-hidden />}
        {t("submitSignUp")}
      </button>
    </form>
  );
}

function SignInForm({ token, initialEmail }: { token: string; initialEmail: string }) {
  const t = useTranslations("parent.invite");
  const bound = useMemo(() => signInAndAcceptAction.bind(null, token), [token]);
  const [state, action, pending] = useActionState(bound, INITIAL);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstError(state, formRef);
  const errors = state.ok === false ? (state.fieldErrors ?? {}) : {};
  const values = state.ok === false ? (state.values ?? {}) : {};

  return (
    <form ref={formRef} action={action} noValidate className="space-y-4" aria-labelledby="invite-signin-title">
      <h2 id="invite-signin-title" className="font-display text-lg font-bold tracking-tight">
        {t("signInTitle")}
      </h2>
      <FormAlert message={state.ok === false ? state.error : undefined} />
      <FormField id="invite-signin-email" label={t("email")} error={errors.email}>
        <input
          id="invite-signin-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          maxLength={254}
          defaultValue={values.email ?? initialEmail}
          className={inputClass}
          {...describedBy("invite-signin-email", { error: errors.email })}
        />
      </FormField>
      <FormField id="invite-signin-password" label={t("password")} error={errors.password}>
        <PasswordInput
          id="invite-signin-password"
          name="password"
          autoComplete="current-password"
          required
          maxLength={PASSWORD_MAX}
          showLabel={t("showPassword")}
          hideLabel={t("hidePassword")}
          {...describedBy("invite-signin-password", { error: errors.password })}
        />
      </FormField>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-3 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-70"
      >
        {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <LogIn className="size-5" aria-hidden />}
        {t("submitSignIn")}
      </button>
    </form>
  );
}
