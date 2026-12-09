"use client";

import { useState, useTransition } from "react";
import { FilePlus2, Loader2, ShieldCheck, ShieldOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { grantConsentAction, revokeConsentAction } from "@/app/app/children/[id]/edit/actions";
import {
  ConsentFields,
  EMPTY_CONSENT,
  clearConsentErrors,
  validateConsent,
  type ConsentErrors,
  type ConsentValue,
} from "@/components/cabinet/consent-fields";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export interface ConsentView {
  guardianName: string;
  relation: string;
  version: string;
  grantedText: string;
  research: boolean;
}

/** Согласие законного представителя: текущее, отзыв (останавливает обработку) и новое согласие. */
export function ConsentPanel({
  childId,
  status,
  active,
  history,
  relationLabels,
}: {
  childId: string;
  status: string;
  /** relation — уже подпись на языке интерфейса. */
  active: ConsentView | null;
  history: { id: string; text: string; closedText: string | null }[];
  relationLabels?: Record<string, string>;
}) {
  const t = useTranslations("cabinet");
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);
  const [value, setValue] = useState<ConsentValue>(EMPTY_CONSENT);
  const [errors, setErrors] = useState<ConsentErrors>({});
  const [pending, startTransition] = useTransition();

  function revoke(e: React.MouseEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await revokeConsentAction(childId);
      if (res.ok) {
        toast.success(t("consent.revoked"));
        setRevokeOpen(false);
      } else {
        toast.error(res.error);
      }
    });
  }

  function renew(e: React.FormEvent) {
    e.preventDefault();
    const next = validateConsent(value, t);
    setErrors(next);
    if (next.guardianName || next.processing) {
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>(next.guardianName ? "#renew-guardian" : "#renew-processing")?.focus(),
      );
      return;
    }
    startTransition(async () => {
      const res = await grantConsentAction(childId, {
        guardianName: value.guardianName.trim(),
        relation: value.relation,
        processing: true,
        research: value.research,
      });
      if (res.ok) {
        toast.success(t("consent.renewed"));
        setRenewOpen(false);
        setValue(EMPTY_CONSENT);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <section id="consent" aria-labelledby="consent-title" className="scroll-mt-24 rounded-2xl border bg-card p-5 shadow-sm sm:p-7">
      <div className="mb-5 space-y-1">
        <h2 id="consent-title" className="text-lg font-semibold">
          {t("consent.title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("consent.description")}</p>
      </div>

      {active ? (
        <div className="rounded-xl border bg-success-soft/50 p-4">
          <p className="mb-3 flex items-center gap-2 font-semibold">
            <ShieldCheck className="size-5 text-success" aria-hidden />
            {t("consent.current")}
          </p>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{t("consent.guardian")}</dt>
              <dd className="font-medium">{active.guardianName}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("consent.relation")}</dt>
              <dd className="font-medium">{active.relation}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("consent.granted")}</dt>
              <dd className="font-medium">{active.grantedText}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("consent.version")}</dt>
              <dd className="font-medium">{active.version}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">{t("consent.research")}</dt>
              <dd className="font-medium">{active.research ? t("common.yes") : t("common.no")}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <p className="flex items-start gap-2 rounded-xl border border-destructive/25 bg-danger-soft p-4 text-sm font-medium">
          <ShieldOff className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          {t("consent.none")}
        </p>
      )}

      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Dialog open={renewOpen} onOpenChange={setRenewOpen}>
          <DialogTrigger asChild>
            <Button className="h-11 rounded-xl px-5" variant={active ? "outline" : "default"} disabled={status === "archived"}>
              <FilePlus2 className="size-4" aria-hidden />
              {t("consent.renew")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl" showCloseButton={false}>
            <form onSubmit={renew} noValidate className="space-y-5">
              <DialogHeader>
                <DialogTitle className="text-xl">{t("consent.renewTitle")}</DialogTitle>
                <DialogDescription>{t("consent.renewText")}</DialogDescription>
              </DialogHeader>
              <ConsentFields
                value={value}
                onChange={(patch) => {
                  setValue((v) => ({ ...v, ...patch }));
                  setErrors((e) => clearConsentErrors(e, patch));
                }}
                errors={errors}
                idPrefix="renew"
                relationLabels={relationLabels}
              />
              <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={() => setRenewOpen(false)}>
                  {t("common.cancel")}
                </Button>
                <Button type="submit" className="h-11 rounded-xl px-5" disabled={pending}>
                  {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
                  {t("consent.renewSubmit")}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {active && (
          <AlertDialog open={revokeOpen} onOpenChange={setRevokeOpen}>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="h-11 rounded-xl border-destructive/40 px-5 text-destructive hover:bg-danger-soft hover:text-destructive">
                <ShieldOff className="size-4" aria-hidden />
                {t("consent.revoke")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("consent.revokeTitle")}</AlertDialogTitle>
                <AlertDialogDescription className="leading-relaxed">{t("consent.revokeText")}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="h-11 rounded-xl">{t("common.cancel")}</AlertDialogCancel>
                <AlertDialogAction variant="destructive" className="h-11 rounded-xl" onClick={revoke} disabled={pending}>
                  {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
                  {t("consent.revokeConfirm")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>

      {history.length > 0 && (
        <details className="group mt-5 rounded-xl border px-4 py-1">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">{t("consent.history")}</summary>
          <ul className="space-y-1.5 pb-3 text-sm">
            {history.map((h) => (
              <li key={h.id} className="text-muted-foreground">
                {h.text}
                {h.closedText && <span> · {h.closedText}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
