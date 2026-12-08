"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, LoaderCircle, Send } from "lucide-react";
import { submitPilotRequest } from "@/app/(marketing)/actions";
import { PILOT_LIMITS, PILOT_ROLES, type PilotState } from "@/app/(marketing)/_lib/pilot";
import { CoachImage } from "@/components/coach-image";
import { cn } from "@/lib/utils";
import { describedBy, FormAlert, FormField, inputClass, textareaClass } from "./form-field";
import { buttonPrimary, buttonSecondary, textLink } from "./ui";

/** Форма заявки на пилот. «Отправить ещё одну» пересоздаёт форму с чистым состоянием. */
export function PilotForm() {
  const [round, setRound] = useState(0);
  return <PilotFormInner key={round} onAgain={() => setRound((r) => r + 1)} />;
}

function PilotFormInner({ onAgain }: { onAgain: () => void }) {
  const t = useTranslations("marketing.pilot");
  const tm = useTranslations("marketing");
  const [state, action, pending] = useActionState<PilotState, FormData>(submitPilotRequest, {});
  const successRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (state.ok) successRef.current?.focus();
  }, [state.ok]);

  if (state.ok) {
    return (
      <div role="status" className="flex flex-col items-center px-2 py-6 text-center">
        <div className="w-28 animate-coach-hop">
          <CoachImage coach="bear" variant="avatar" sizes="112px" alt="" />
        </div>
        <h3 ref={successRef} tabIndex={-1} className="mt-4 font-display text-2xl font-bold outline-none">
          {t("successTitle")}
        </h3>
        {state.contact && (
          <p className="mt-3 text-lg text-foreground/85 [overflow-wrap:anywhere]">
            {/* Телефон не переносим посередине (неразрывные пробелы), длинный email может переноситься. */}
            {t("successText", { contact: state.contact.replace(/ /g, " ") })}
          </p>
        )}
        <button type="button" onClick={onAgain} className={cn(buttonSecondary, "mt-6")}>
          {t("again")}
        </button>
      </div>
    );
  }

  const errors = state.ok === false ? (state.fieldErrors ?? {}) : {};
  const values = state.ok === false ? (state.values ?? {}) : {};
  const optional = tm("optional");

  return (
    <form action={action} noValidate aria-label={t("formLabel")} className="space-y-5">
      <FormAlert message={state.ok === false ? state.error : undefined} />

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="pilot-name" label={t("name")} error={errors.name}>
          <input
            id="pilot-name"
            name="name"
            autoComplete="name"
            required
            maxLength={PILOT_LIMITS.name}
            defaultValue={values.name}
            className={inputClass}
            {...describedBy("pilot-name", { error: errors.name })}
          />
        </FormField>
        <FormField id="pilot-contact" label={t("contact")} hint={t("contactHint")} error={errors.contact}>
          <input
            id="pilot-contact"
            name="contact"
            autoComplete="email"
            required
            maxLength={PILOT_LIMITS.contact}
            defaultValue={values.contact}
            className={inputClass}
            {...describedBy("pilot-contact", { hint: t("contactHint"), error: errors.contact })}
          />
        </FormField>
        <FormField id="pilot-org" label={t("org")} optionalLabel={optional} error={errors.org}>
          <input
            id="pilot-org"
            name="org"
            autoComplete="organization"
            maxLength={PILOT_LIMITS.org}
            defaultValue={values.org}
            className={inputClass}
            {...describedBy("pilot-org", { error: errors.org })}
          />
        </FormField>
        <FormField id="pilot-city" label={t("city")} optionalLabel={optional} error={errors.city}>
          <input
            id="pilot-city"
            name="city"
            autoComplete="address-level2"
            maxLength={PILOT_LIMITS.city}
            defaultValue={values.city}
            className={inputClass}
            {...describedBy("pilot-city", { error: errors.city })}
          />
        </FormField>
        <FormField id="pilot-role" label={t("role")} optionalLabel={optional} error={errors.role} className="sm:col-span-2">
          <div className="relative">
            <select
              id="pilot-role"
              name="role"
              defaultValue={values.role ?? ""}
              className={cn(inputClass, "appearance-none pr-11")}
              {...describedBy("pilot-role", { error: errors.role })}
            >
              <option value="">{t("rolePlaceholder")}</option>
              {PILOT_ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(`roles.${r}`)}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-muted-foreground"
            />
          </div>
        </FormField>
        <FormField
          id="pilot-message"
          label={t("message")}
          optionalLabel={optional}
          hint={t("messageHint")}
          error={errors.message}
          className="sm:col-span-2"
        >
          <textarea
            id="pilot-message"
            name="message"
            rows={4}
            maxLength={PILOT_LIMITS.message}
            defaultValue={values.message}
            className={textareaClass}
            {...describedBy("pilot-message", { hint: t("messageHint"), error: errors.message })}
          />
        </FormField>
      </div>

      {/* Honeypot: скрыто от людей и вспомогательных технологий, боты его заполняют. */}
      <div aria-hidden className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label htmlFor="pilot-website">{t("honeypot")}</label>
        <input id="pilot-website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">
        {t.rich("consent", {
          link: (chunks) => (
            <Link href="/privacy" className={textLink}>
              {chunks}
            </Link>
          ),
        })}
      </p>

      <button type="submit" data-testid="pilot-submit" disabled={pending} className={cn(buttonPrimary, "w-full sm:w-auto")}>
        {pending ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Send className="size-5" aria-hidden />}
        {pending ? t("pending") : t("submit")}
      </button>
    </form>
  );
}
