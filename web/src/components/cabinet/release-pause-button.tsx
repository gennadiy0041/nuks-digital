"use client";

import { useState, useTransition } from "react";
import { Loader2, PlayCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { releasePauseAction } from "@/app/app/children/[id]/edit/actions";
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

/** «Вернуть раньше»: снять паузу после стоп-сигнала. Решение специалиста, с подтверждением и записью в журнал. */
export function ReleasePauseButton({
  childId,
  exerciseId,
  exerciseName,
  disabled = false,
}: {
  childId: string;
  exerciseId: string;
  exerciseName: string;
  disabled?: boolean;
}) {
  const t = useTranslations("cabinet");
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirm(e: React.MouseEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await releasePauseAction(childId, exerciseId);
      if (res.ok) {
        toast.success(t("pauses.released", { name: exerciseName }));
        setOpen(false);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="outline" className="h-11 rounded-xl" disabled={disabled}>
          <PlayCircle className="size-4" aria-hidden />
          {t("pauses.release")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("pauses.confirmTitle", { name: exerciseName })}</AlertDialogTitle>
          <AlertDialogDescription>{t("pauses.confirmText")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 rounded-xl">{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction className="h-11 rounded-xl" onClick={confirm} disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {t("pauses.confirmAction")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
