"use client";

import { useRef, useState, useTransition } from "react";
import { CircleAlert, Loader2, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { requestPlanAction } from "@/app/app/team/tariff/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Plan = "center" | "private";
type Field = "plan" | "contact" | "comment";

const inputClass =
  "block w-full rounded-xl border border-input bg-card px-4 text-base outline-none placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35 aria-invalid:border-destructive aria-invalid:ring-destructive/15";

/** Заявка на тариф: тариф, контакт, комментарий. Без оплаты — команда свяжется и подключит тариф вручную. */
export function PlanRequestForm({
  defaultPlan,
  defaultContact,
  prices,
}: {
  defaultPlan: Plan;
  defaultContact: string;
  prices: Record<Plan, string>;
}) {
  const t = useTranslations("team.tariff");
  const tc = useTranslations("team.common");
  const [plan, setPlan] = useState<Plan>(defaultPlan);
  const [contact, setContact] = useState(defaultContact);
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (contact.trim().length < 3) {
      setErrors({ contact: t("errors.contact") });
      requestAnimationFrame(() => document.getElementById("plan-contact")?.focus());
      return;
    }
    setErrors({});
    startTransition(async () => {
      const res = await requestPlanAction({ plan, contact, comment });
      if (res.ok) {
        toast.success(t("sent"));
        return;
      }
      if ("fieldErrors" in res && res.fieldErrors) {
        setErrors(res.fieldErrors);
        requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      }
      if (res.error) setFormError(res.error);
    });
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="space-y-5" data-testid="team-plan-form">
      {formError && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/25 bg-danger-soft px-4 py-3 text-sm font-medium text-[#8f3424]">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {formError}
        </p>
      )}

      <fieldset>
        <legend className="mb-2 text-[15px] font-semibold">{t("plan")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(["center", "private"] as const).map((p) => (
            <label
              key={p}
              className="flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border-2 border-border bg-card p-3.5 transition-colors hover:border-[#d9b99c] has-[:checked]:border-primary has-[:checked]:bg-peach-soft has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40"
            >
              <input
                type="radio"
                name="plan"
                value={p}
                checked={plan === p}
                onChange={() => setPlan(p)}
                className="mt-0.5 size-5 shrink-0 accent-[#a8533a]"
                data-testid={`team-plan-${p}`}
              />
              <span className="min-w-0">
                <span className="block font-semibold leading-tight">{t(`plans.${p}`)}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">
                  {prices[p]} {t("perMonth")}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <label htmlFor="plan-contact" className="block text-[15px] font-semibold">
          {t("contact")}
        </label>
        <input
          id="plan-contact"
          name="contact"
          autoComplete="tel"
          maxLength={120}
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          aria-invalid={errors.contact ? true : undefined}
          aria-describedby={errors.contact ? "plan-contact-error" : "plan-contact-hint"}
          className={cn(inputClass, "h-12 sm:max-w-md")}
          data-testid="team-plan-contact"
        />
        {errors.contact ? (
          <p id="plan-contact-error" className="flex items-center gap-1.5 text-sm font-medium text-destructive">
            <CircleAlert className="size-4" aria-hidden />
            {errors.contact}
          </p>
        ) : (
          <p id="plan-contact-hint" className="text-sm text-muted-foreground">
            {t("contactHint")}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="plan-comment" className="block text-[15px] font-semibold">
          {t("comment")}
          <span className="font-normal text-muted-foreground"> · {tc("optional")}</span>
        </label>
        <textarea
          id="plan-comment"
          name="comment"
          rows={3}
          maxLength={600}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          aria-invalid={errors.comment ? true : undefined}
          aria-describedby={errors.comment ? "plan-comment-error" : "plan-comment-hint"}
          className={cn(inputClass, "min-h-24 py-3")}
        />
        {errors.comment ? (
          <p id="plan-comment-error" className="flex items-center gap-1.5 text-sm font-medium text-destructive">
            <CircleAlert className="size-4" aria-hidden />
            {errors.comment}
          </p>
        ) : (
          <p id="plan-comment-hint" className="text-sm text-muted-foreground">
            {t("commentHint")}
          </p>
        )}
      </div>

      <Button type="submit" className="h-12 rounded-xl px-6 text-[15px]" disabled={pending} data-testid="team-plan-submit">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
        {pending ? t("sending") : t("submit")}
      </Button>
    </form>
  );
}
