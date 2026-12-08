"use client";

import { useState, useTransition } from "react";
import { Loader2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { revokeStaffInviteAction } from "@/app/app/team/actions";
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

/** «Отозвать» приглашение: ссылка перестаёт работать сразу. */
export function RevokeInviteButton({ inviteId, label }: { inviteId: string; label: string }) {
  const t = useTranslations("team");
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function revoke(e: React.MouseEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await revokeStaffInviteAction(inviteId);
      if (res.ok) {
        setOpen(false);
        toast.success(t("pending.revoked"));
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-xl px-4"
          aria-label={t("pending.revokeFor", { role: label })}
          data-testid="team-invite-revoke"
        >
          <X className="size-4" aria-hidden />
          {t("pending.revoke")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>{t("pending.revokeTitle")}</AlertDialogTitle>
          <AlertDialogDescription className="leading-relaxed">{t("pending.revokeText")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 rounded-xl" disabled={pending}>
            {t("common.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction className="h-11 rounded-xl" onClick={revoke} disabled={pending} data-testid="team-invite-revoke-confirm">
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {pending ? t("pending.revoking") : t("pending.revoke")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
