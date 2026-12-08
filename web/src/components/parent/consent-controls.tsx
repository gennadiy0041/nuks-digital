"use client";

import { useState, useTransition } from "react";
import { FileSignature, Loader2, ShieldCheck, ShieldOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { grantConsentAction, revokeConsentAction } from "@/app/parent/actions";
import { CheckCard } from "@/components/parent/check-card";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CONSENT_TEXT, CONSENT_VERSION } from "@/lib/consent";

/**
 * Согласие в кабинете родителя: «Отозвать согласие» (останавливает обработку) и «Дать согласие снова» /
 * «Изменить согласие» (новая запись согласия от имени родителя по действующей редакции текста).
 */
export function ConsentControls({
  childId,
  childName,
  active,
  research,
  signerLine,
  preview = false,
}: {
  childId: string;
  childName: string;
  /** Согласие действует. */
  active: boolean;
  /** Текущее отдельное согласие на обезличенные данные. */
  research: boolean;
  /** «Согласие оформляется от вашего имени: …» */
  signerLine: string;
  preview?: boolean;
}) {
  const t = useTranslations("parent.view.consent");
  const tc = useTranslations("parent.common");
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [grantOpen, setGrantOpen] = useState(false);
  const [processing, setProcessing] = useState(active);
  const [researchOn, setResearchOn] = useState(research);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function revoke(e: React.MouseEvent) {
    e.preventDefault();
    startTransition(async () => {
      try {
        const res = await revokeConsentAction(childId);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        setRevokeOpen(false);
        toast.success(t("revokedToast"));
      } catch {
        toast.error(tc("networkError"));
      }
    });
  }

  function grant(e: React.FormEvent) {
    e.preventDefault();
    if (!processing) {
      setError(t("processingRequired"));
      document.getElementById(`consent-processing-${childId}`)?.focus();
      return;
    }
    startTransition(async () => {
      try {
        const res = await grantConsentAction(childId, { processing: true, research: researchOn });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        setGrantOpen(false);
        toast.success(active ? t("changedToast") : t("grantedToast"));
      } catch {
        toast.error(tc("networkError"));
      }
    });
  }

  if (preview) {
    return (
      <div className="flex flex-col gap-2 @md:flex-row">
        <Button type="button" variant="outline" className="h-12 rounded-xl px-5 text-base" disabled>
          {active ? <ShieldOff className="size-5" aria-hidden /> : <ShieldCheck className="size-5" aria-hidden />}
          {active ? t("revoke") : t("grant")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 @md:flex-row @md:flex-wrap">
      {active && (
        <AlertDialog open={revokeOpen} onOpenChange={setRevokeOpen}>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className="h-12 rounded-xl border-destructive/40 px-5 text-base text-destructive hover:bg-danger-soft hover:text-destructive"
            >
              <ShieldOff className="size-5" aria-hidden />
              {t("revoke")}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("revokeTitle")}</AlertDialogTitle>
              <AlertDialogDescription className="leading-relaxed">{t("revokeText", { name: childName })}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-11 rounded-xl">{tc("cancel")}</AlertDialogCancel>
              <Button type="button" variant="destructive" className="h-11 rounded-xl" onClick={revoke} disabled={pending}>
                {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ShieldOff className="size-4" aria-hidden />}
                {t("revokeConfirm")}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      <Dialog
        open={grantOpen}
        onOpenChange={(open) => {
          setGrantOpen(open);
          if (open) {
            setProcessing(active);
            setResearchOn(research);
            setError(null);
          }
        }}
      >
        <DialogTrigger asChild>
          <Button
            type="button"
            variant={active ? "ghost" : "default"}
            className={active ? "h-12 rounded-xl px-5 text-base underline-offset-4 hover:underline" : "h-12 rounded-xl px-5 text-base"}
          >
            <ShieldCheck className="size-5" aria-hidden />
            {active ? t("change") : t("grant")}
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
          <form onSubmit={grant} className="grid gap-5">
            <DialogHeader>
              <DialogTitle>{t("grantTitle")}</DialogTitle>
              <DialogDescription>{signerLine}</DialogDescription>
            </DialogHeader>

            <section className="space-y-2 rounded-2xl border bg-secondary/40 p-4">
              <h3 className="flex items-center gap-2 font-semibold">
                <FileSignature className="size-5 shrink-0 text-primary" aria-hidden />
                {CONSENT_TEXT.processing.title}
              </h3>
              {CONSENT_TEXT.processing.body.map((p, i) => (
                <p key={i} className="text-sm leading-relaxed text-foreground/85">
                  {p}
                </p>
              ))}
              <p className="text-xs text-muted-foreground">{t("versionNote", { version: CONSENT_VERSION })}</p>
            </section>

            <div className="space-y-2">
              <CheckCard
                id={`consent-processing-${childId}`}
                checked={processing}
                onChange={(on) => {
                  setProcessing(on);
                  if (on) setError(null);
                }}
                invalid={!!error}
                describedBy={error ? `consent-processing-error-${childId}` : undefined}
                title={
                  <>
                    {t("processingCheck")} <span className="text-destructive">*</span>
                  </>
                }
              />
              {error && (
                <p id={`consent-processing-error-${childId}`} role="alert" className="text-sm font-medium text-destructive">
                  {error}
                </p>
              )}
            </div>

            <section className="space-y-3 rounded-2xl border p-4">
              <h3 className="font-semibold">
                {CONSENT_TEXT.research.title}{" "}
                <span className="text-sm font-normal text-muted-foreground">({t("optional")})</span>
              </h3>
              {CONSENT_TEXT.research.body.map((p, i) => (
                <p key={i} className="text-sm leading-relaxed text-foreground/85">
                  {p}
                </p>
              ))}
              <CheckCard
                id={`consent-research-${childId}`}
                checked={researchOn}
                onChange={setResearchOn}
                title={t("researchCheck")}
                description={t("researchHint")}
              />
            </section>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={() => setGrantOpen(false)}>
                {tc("cancel")}
              </Button>
              <Button type="submit" className="h-11 rounded-xl" disabled={pending}>
                {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ShieldCheck className="size-4" aria-hidden />}
                {active ? t("submitChange") : t("submit")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
