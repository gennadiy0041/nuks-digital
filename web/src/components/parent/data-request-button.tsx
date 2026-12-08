"use client";

import { useState, useTransition } from "react";
import { Download, Loader2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { createDataRequestAction } from "@/app/parent/actions";
import type { DataRequestType } from "@/components/parent/rules";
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

/** Запрос выгрузки (сразу) или удаления (после подтверждения) данных ребёнка. Исполняет центр. */
export function DataRequestButton({
  childId,
  childName,
  type,
  preview = false,
}: {
  childId: string;
  childName: string;
  type: DataRequestType;
  preview?: boolean;
}) {
  const t = useTranslations("parent.view.rights");
  const tc = useTranslations("parent.common");
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const Icon = type === "export" ? Download : Trash2;
  const label = type === "export" ? t("exportButton") : t("deleteButton");
  const buttonClass = "mt-auto h-12 w-full rounded-xl px-5 text-base @md:w-auto";

  function send() {
    startTransition(async () => {
      try {
        const res = await createDataRequestAction(childId, type);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        setOpen(false);
        toast.success(t("sent"));
      } catch {
        toast.error(tc("networkError"));
      }
    });
  }

  if (preview) {
    return (
      <Button type="button" variant="outline" className={buttonClass} disabled>
        <Icon className="size-5" aria-hidden />
        {label}
      </Button>
    );
  }

  if (type === "export") {
    return (
      <Button type="button" variant="outline" className={buttonClass} onClick={send} disabled={pending}>
        {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Icon className="size-5" aria-hidden />}
        {label}
      </Button>
    );
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className={`${buttonClass} border-destructive/40 text-destructive hover:bg-danger-soft hover:text-destructive`}
        >
          <Icon className="size-5" aria-hidden />
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("deleteConfirmTitle")}</AlertDialogTitle>
          <AlertDialogDescription className="leading-relaxed">{t("deleteConfirmText", { name: childName })}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 rounded-xl">{tc("cancel")}</AlertDialogCancel>
          <Button type="button" variant="destructive" className="h-11 rounded-xl" onClick={send} disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
            {t("deleteConfirm")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
