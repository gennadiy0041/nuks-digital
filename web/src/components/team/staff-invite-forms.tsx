"use client";

import { useActionState, useId, useRef, useState } from "react";
import Link from "next/link";
import { LoaderCircle, LogIn, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  joinSignedInAction,
  signInAndJoinAction,
  signUpAndJoinAction,
  type JoinState,
} from "@/app/invite/staff/[token]/actions";
import { describedBy, FormAlert, FormField, inputClass } from "@/components/marketing/form-field";
import { PasswordInput } from "@/components/marketing/password-input";
import { buttonPrimary, textLink } from "@/components/marketing/ui";
import { useFocusFirstInvalid } from "@/components/marketing/use-focus-first-invalid";
import { cn } from "@/lib/utils";

const INITIAL: JoinState = {};

function errorsOf(state: JoinState) {
  return state.ok === false ? (state.fieldErrors ?? {}) : {};
}

/** Общая ошибка формы; при ошибках полей — «Проверьте поля», чтобы role="alert" сообщил, что форма не отправлена. */
function formErrorOf(state: JoinState, checkFields: string): string | undefined {
  if (state.ok !== false) return undefined;
  return state.error ?? (Object.keys(state.fieldErrors ?? {}).length > 0 ? checkFields : undefined);
}

/** Вошедший пользователь: одна кнопка «Присоединиться к команде». */
export function JoinSignedInForm({ token }: { token: string }) {
  const t = useTranslations("team.join");
  const [state, action, pending] = useActionState(joinSignedInAction, INITIAL);
  return (
    <form action={action} className="space-y-3">
      <FormAlert message={formErrorOf(state, t("checkFields"))} />
      <input type="hidden" name="token" value={token} />
      <button type="submit" className={cn(buttonPrimary, "w-full py-2.5 leading-tight")} disabled={pending} data-testid="staff-invite-join">
        {pending ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <UserPlus className="size-5" aria-hidden />}
        {pending ? t("joining") : t("join")}
      </button>
    </form>
  );
}

/** Не вошёл: «Я здесь впервые» (регистрация) или «У меня есть аккаунт» (вход) — и сразу в команду. */
export function JoinAuthForms({ token, defaultTitle }: { token: string; defaultTitle: string }) {
  const t = useTranslations("team.join");
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [emailHint, setEmailHint] = useState("");
  const groupId = useId();

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="sr-only">{t("modes.label")}</legend>
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-secondary p-1">
          {(["new", "existing"] as const).map((m) => (
            <label
              key={m}
              className={cn(
                "flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-3 text-center text-[15px] font-semibold leading-tight transition-colors",
                "text-foreground/75 hover:text-foreground has-[:checked]:bg-card has-[:checked]:text-foreground has-[:checked]:shadow-sm",
                "has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
              )}
            >
              <input
                type="radio"
                name={`${groupId}-mode`}
                value={m}
                checked={mode === m}
                onChange={() => setMode(m)}
                className="sr-only"
                data-testid={`staff-invite-mode-${m}`}
              />
              {t(`modes.${m}`)}
            </label>
          ))}
        </div>
      </fieldset>
      {mode === "new" ? (
        <div>
          <SignUpForm
            token={token}
            defaultTitle={defaultTitle}
            onEmailTaken={(email) => {
              setEmailHint(email);
              setMode("existing");
            }}
          />
        </div>
      ) : (
        <div>
          <SignInForm token={token} defaultEmail={emailHint} />
        </div>
      )}
    </div>
  );
}

function SignUpForm({
  token,
  defaultTitle,
  onEmailTaken,
}: {
  token: string;
  defaultTitle: string;
  onEmailTaken: (email: string) => void;
}) {
  const t = useTranslations("team.join");
  const [state, action, pending] = useActionState(signUpAndJoinAction, INITIAL);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstInvalid(formRef, state);
  const errors = errorsOf(state);
  const values = state.ok === false ? (state.values ?? {}) : {};

  return (
    <form ref={formRef} action={action} noValidate className="space-y-5" data-testid="staff-invite-signup">
      <FormAlert message={formErrorOf(state, t("checkFields"))} />
      <input type="hidden" name="token" value={token} />

      <FormField id="si-name" label={t("name")} error={errors.name}>
        <input
          id="si-name"
          name="name"
          autoComplete="name"
          required
          maxLength={80}
          defaultValue={values.name}
          className={inputClass}
          {...describedBy("si-name", { error: errors.name })}
        />
      </FormField>

      <FormField id="si-email" label={t("email")} error={errors.email}>
        <input
          id="si-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          placeholder={t("emailPlaceholder")}
          defaultValue={values.email}
          className={inputClass}
          {...describedBy("si-email", { error: errors.email })}
        />
      </FormField>
      {state.ok === false && state.code === "emailTaken" && (
        <p className="-mt-3 pl-6 text-sm">
          <button type="button" className={cn(textLink, "min-h-11")} onClick={() => onEmailTaken(values.email ?? "")}>
            {t("modes.existing")}
          </button>
        </p>
      )}

      <FormField id="si-password" label={t("password")} hint={t("passwordHint")} error={errors.password}>
        <PasswordInput
          id="si-password"
          name="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          showLabel={t("showPassword")}
          hideLabel={t("hidePassword")}
          {...describedBy("si-password", { hint: t("passwordHint"), error: errors.password })}
        />
      </FormField>

      <FormField id="si-title" label={t("position")} hint={t("positionHint")} error={errors.title}>
        <input
          id="si-title"
          name="title"
          autoComplete="organization-title"
          maxLength={80}
          defaultValue={values.title ?? defaultTitle}
          className={inputClass}
          {...describedBy("si-title", { hint: t("positionHint"), error: errors.title })}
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
            {...describedBy("si-agree", { error: errors.agree })}
          />
          <span>
            {t.rich("agree", {
              link: (chunks) => (
                <Link href="/privacy" target="_blank" className={textLink}>
                  {chunks}
                </Link>
              ),
            })}
          </span>
        </label>
        {errors.agree && (
          <p id="si-agree-error" className="text-sm font-medium text-destructive">
            {errors.agree}
          </p>
        )}
      </div>

      <button type="submit" className={cn(buttonPrimary, "w-full py-2.5 leading-tight")} disabled={pending} data-testid="staff-invite-signup-submit">
        {pending && <LoaderCircle className="size-5 animate-spin" aria-hidden />}
        {pending ? t("pending") : t("submitNew")}
      </button>
    </form>
  );
}

function SignInForm({ token, defaultEmail }: { token: string; defaultEmail: string }) {
  const t = useTranslations("team.join");
  const [state, action, pending] = useActionState(signInAndJoinAction, INITIAL);
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstInvalid(formRef, state);
  const errors = errorsOf(state);
  const values = state.ok === false ? (state.values ?? {}) : {};

  return (
    <form ref={formRef} action={action} noValidate className="space-y-5" data-testid="staff-invite-signin">
      <FormAlert message={formErrorOf(state, t("checkFields"))} />
      <input type="hidden" name="token" value={token} />

      <FormField id="sl-email" label={t("email")} error={errors.email}>
        <input
          id="sl-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          placeholder={t("emailPlaceholder")}
          defaultValue={values.email ?? defaultEmail}
          className={inputClass}
          {...describedBy("sl-email", { error: errors.email })}
        />
      </FormField>

      <FormField id="sl-password" label={t("password")} error={errors.password}>
        <PasswordInput
          id="sl-password"
          name="password"
          autoComplete="current-password"
          required
          maxLength={128}
          showLabel={t("showPassword")}
          hideLabel={t("hidePassword")}
          {...describedBy("sl-password", { error: errors.password })}
        />
      </FormField>

      <button type="submit" className={cn(buttonPrimary, "w-full py-2.5 leading-tight")} disabled={pending} data-testid="staff-invite-signin-submit">
        {pending ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <LogIn className="size-5" aria-hidden />}
        {pending ? t("pending") : t("submitExisting")}
      </button>
    </form>
  );
}
