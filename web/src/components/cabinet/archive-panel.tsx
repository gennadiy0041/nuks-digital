"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { archiveChildAction, unarchiveChildAction } from "@/app/app/children/[id]/edit/actions";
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

/** Архив: ничего не удаляет, только убирает ребёнка из работы и напоминаний. */
export function ArchivePanel({ childId, childName, status }: { childId: string; childName: string; status: string }) {
  const t = useTranslations("cabinet");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const archived = status === "archived";

  function archive(e: React.MouseEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await archiveChildAction(childId);
      if (res.ok) {
        toast.success(t("archive.done"));
        setOpen(false);
        router.push("/app/children");
      } else {
        toast.error(res.error);
      }
    });
  }

  function restore() {
    startTransition(async () => {
      const res = await unarchiveChildAction(childId);
      if (res.ok) {
        if (res.status === "active") toast.success(t("archive.restored"));
        else toast.warning(t("archive.restoredStopped"));
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <section id="archive" aria-labelledby="archive-title" className="scroll-mt-24 rounded-2xl border bg-card p-5 shadow-sm sm:p-7">
      <h2 id="archive-title" className="text-lg font-semibold">
        {t("archive.title")}
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{archived ? t("archive.archivedText") : t("archive.text")}</p>
      <div className="mt-4">
        {archived ? (
          <Button className="h-11 rounded-xl px-5" onClick={restore} disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArchiveRestore className="size-4" aria-hidden />}
            {t("archive.restore")}
          </Button>
        ) : (
          <AlertDialog open={open} onOpenChange={setOpen}>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="h-11 rounded-xl px-5">
                <Archive className="size-4" aria-hidden />
                {t("archive.action")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("archive.confirmTitle", { name: childName })}</AlertDialogTitle>
                <AlertDialogDescription className="leading-relaxed">{t("archive.confirmText")}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="h-11 rounded-xl">{t("common.cancel")}</AlertDialogCancel>
                <AlertDialogAction className="h-11 rounded-xl" onClick={archive} disabled={pending}>
                  {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
                  {t("archive.confirm")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </section>
  );
}
