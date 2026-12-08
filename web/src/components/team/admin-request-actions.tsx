"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { resolvePlanRequestAction } from "@/app/admin/actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

/** «Подключить» / «Отклонить» заявку на тариф — с подтверждением (тариф центра меняется сразу). */
export function AdminRequestActions({ requestId, orgName, planLabel }: { requestId: string; orgName: string; planLabel: string }) {
  const t = useTranslations("team");
  const [decision, setDecision] = useState<"activate" | "reject" | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm(e: React.MouseEvent) {
    e.preventDefault();
    if (!decision) return;
    startTransition(async () => {
      const res = await resolvePlanRequestAction(requestId, decision);
      if (res.ok) {
        toast.success(decision === "activate" ? t("admin.activated") : t("admin.rejected"));
        setDecision(null);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        className="h-11 rounded-xl px-4"
        onClick={() => setDecision("activate")}
        aria-label={t("admin.activateFor", { plan: planLabel, org: orgName })}
        data-testid="admin-plan-activate"
      >
        <Check className="size-4" aria-hidden />
        {t("admin.activate")}
      </Button>
      <Button
        type="button"
        variant="outline"
        className="h-11 rounded-xl px-4"
        onClick={() => setDecision("reject")}
        aria-label={t("admin.rejectFor", { org: orgName })}
        data-testid="admin-plan-reject"
      >
        <X className="size-4" aria-hidden />
        {t("admin.reject")}
      </Button>

      <AlertDialog open={decision !== null} onOpenChange={(o) => !o && !pending && setDecision(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="leading-snug">
              {decision === "reject"
                ? t("admin.rejectTitle", { org: orgName })
                : t("admin.activateTitle", { plan: planLabel, org: orgName })}
            </AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed">
              {decision === "reject" ? t("admin.rejectText") : t("admin.activateText")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 rounded-xl" disabled={pending}>
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction className="h-11 rounded-xl" onClick={confirm} disabled={pending} data-testid="admin-plan-confirm">
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {pending ? t("admin.working") : decision === "reject" ? t("admin.reject") : t("admin.activate")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
