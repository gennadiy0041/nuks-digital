"use client";

import { useState, useTransition } from "react";
import { Download, Loader2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { deleteChildDataAction, exportChildDataAction } from "@/app/app/children/[id]/edit/actions";
import { sameChildName } from "@/components/cabinet/child-rules";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Сохранить текст как файл (без сторонних библиотек и запросов: Blob в памяти браузера). */
function saveFile(fileName: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "application/json;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Права законного представителя (PROMPT §10): выгрузка всех данных ребёнка одним файлом и полное удаление по запросу.
 * Выгрузить может любой, кто ведёт ребёнка; удалить — руководитель или старший специалист, с подтверждением именем.
 */
export function DataRightsPanel({ childId, childName, canDelete }: { childId: string; childName: string; canDelete: boolean }) {
  const t = useTranslations("cabinet");
  const [exporting, startExport] = useTransition();
  const [deleting, startDelete] = useTransition();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const confirmed = sameChildName(typed, childName);

  function download() {
    startExport(async () => {
      const res = await exportChildDataAction(childId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      saveFile(res.fileName, res.content);
      toast.success(t("dataRights.exported"));
    });
  }

  function remove(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmed || deleting) return;
    startDelete(async () => {
      // При успехе действие само переводит на список детей; сюда возвращается только ошибка.
      const res = await deleteChildDataAction(childId, typed);
      if (res && !res.ok) toast.error(res.error);
    });
  }

  return (
    <section id="data" aria-labelledby="data-title" className="scroll-mt-24 rounded-2xl border bg-card p-5 shadow-sm sm:p-7">
      <h2 id="data-title" className="text-lg font-semibold">
        {t("dataRights.title")}
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t("dataRights.description")}</p>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div className="flex flex-col items-start gap-4 rounded-xl border bg-background p-4">
          <div className="space-y-1">
            <h3 className="font-semibold">{t("dataRights.exportTitle")}</h3>
            <p className="text-sm text-muted-foreground">{t("dataRights.exportText")}</p>
          </div>
          <Button variant="outline" className="mt-auto h-11 rounded-xl px-5" onClick={download} disabled={exporting}>
            {exporting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
            {exporting ? t("dataRights.exporting") : t("dataRights.export")}
          </Button>
        </div>

        <div className="flex flex-col items-start gap-4 rounded-xl border border-destructive/25 bg-danger-soft/40 p-4">
          <div className="space-y-1">
            <h3 className="font-semibold">{t("dataRights.deleteTitle")}</h3>
            <p className="text-sm text-muted-foreground">{t("dataRights.deleteText")}</p>
          </div>
          {canDelete ? (
            <AlertDialog
              open={open}
              onOpenChange={(next) => {
                setOpen(next);
                if (!next) setTyped("");
              }}
            >
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  className="mt-auto h-11 rounded-xl border-destructive/40 px-5 text-destructive hover:bg-danger-soft hover:text-destructive"
                >
                  <Trash2 className="size-4" aria-hidden />
                  {t("dataRights.delete")}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <form onSubmit={remove} className="grid gap-4">
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t("dataRights.confirmTitle", { name: childName })}</AlertDialogTitle>
                    <AlertDialogDescription className="leading-relaxed">{t("dataRights.confirmText")}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <div className="grid gap-2">
                    <Label htmlFor="delete-confirm-name" className="leading-snug">
                      {t("dataRights.confirmLabel", { name: childName })}
                    </Label>
                    <Input
                      id="delete-confirm-name"
                      value={typed}
                      onChange={(e) => setTyped(e.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                      className="h-11 rounded-xl text-base"
                    />
                  </div>
                  <AlertDialogFooter>
                    <AlertDialogCancel className="h-11 rounded-xl">{t("common.cancel")}</AlertDialogCancel>
                    <Button type="submit" variant="destructive" className="h-11 rounded-xl" disabled={!confirmed || deleting}>
                      {deleting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
                      {t("dataRights.confirm")}
                    </Button>
                  </AlertDialogFooter>
                </form>
              </AlertDialogContent>
            </AlertDialog>
          ) : (
            <p className="mt-auto text-sm font-medium">{t("dataRights.deleteHeadOnly")}</p>
          )}
        </div>
      </div>
    </section>
  );
}
