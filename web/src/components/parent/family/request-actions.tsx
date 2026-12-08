"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CircleCheck, CircleX, Download, Loader2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { exportForRequestAction, resolveDataRequestAction } from "@/app/app/children/[id]/family/actions";
import { REJECT_COMMENT_MIN, RESOLVE_COMMENT_MAX, type DataRequestType } from "@/components/parent/rules";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/** Сохранить текст как файл (Blob в памяти браузера, без внешних запросов). */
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
 * Действия по открытому запросу родителя: «Выгрузить данные» (файл JSON — тот же, что на странице ребёнка),
 * для удаления — переход к удалению (руководитель), «Отметить выполненным» и «Отклонить» с комментарием для родителя.
 */
export function RequestActions({
  childId,
  requestId,
  type,
  canResolve,
  context,
}: {
  childId: string;
  requestId: string;
  type: DataRequestType;
  /** Запрос на удаление решает руководитель или старший специалист. */
  canResolve: boolean;
  /** «Выгрузка данных» — для имён кнопок у скринридера. */
  context: string;
}) {
  const t = useTranslations("parent.family.requests");
  const tc = useTranslations("parent.common");
  const [exporting, startExport] = useTransition();

  function download() {
    startExport(async () => {
      try {
        const res = await exportForRequestAction(childId, requestId);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        saveFile(res.fileName, res.content);
        toast.success(t("exported"));
      } catch {
        toast.error(tc("networkError"));
      }
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      {type === "export" && (
        <Button type="button" className="h-11 rounded-xl px-4" onClick={download} disabled={exporting}>
          {exporting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
          {exporting ? t("exporting") : t("export")}
        </Button>
      )}
      {type === "delete" && canResolve && (
        <Button asChild variant="outline" className="h-11 rounded-xl px-4 text-destructive hover:bg-danger-soft hover:text-destructive">
          <Link href={`/app/children/${childId}/edit#data`}>
            <Trash2 className="size-4" aria-hidden />
            {t("toDelete")}
          </Link>
        </Button>
      )}
      {canResolve && (
        <>
          <ResolveDialog childId={childId} requestId={requestId} status="done" type={type} context={context} />
          <ResolveDialog childId={childId} requestId={requestId} status="rejected" type={type} context={context} />
        </>
      )}
    </div>
  );
}

function ResolveDialog({
  childId,
  requestId,
  status,
  type,
  context,
}: {
  childId: string;
  requestId: string;
  status: "done" | "rejected";
  type: DataRequestType;
  context: string;
}) {
  const t = useTranslations("parent.family.requests");
  const tc = useTranslations("parent.common");
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const reject = status === "rejected";
  const fieldId = `resolve-${status}-${requestId}`;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (reject && comment.trim().length < REJECT_COMMENT_MIN) {
      setError(t("commentRequired", { min: REJECT_COMMENT_MIN }));
      document.getElementById(fieldId)?.focus();
      return;
    }
    startTransition(async () => {
      try {
        const res = await resolveDataRequestAction(childId, requestId, { status, comment });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        setOpen(false);
        toast.success(reject ? t("resolvedRejected") : t("resolvedDone"));
      } catch {
        toast.error(tc("networkError"));
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setComment("");
          setError(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-xl px-4"
          aria-label={`${reject ? t("reject") : t("markDone")}: ${context}`}
        >
          {reject ? <CircleX className="size-4" aria-hidden /> : <CircleCheck className="size-4" aria-hidden />}
          {reject ? t("reject") : t("markDone")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{reject ? t("rejectTitle") : t("doneTitle")}</DialogTitle>
            <DialogDescription className="leading-relaxed">
              {reject ? t("rejectText") : type === "delete" ? t("doneTextDelete") : t("doneText")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <label htmlFor={fieldId} className="block text-[15px] font-medium">
              {t("commentLabel")}
              {!reject && <span className="font-normal text-muted-foreground"> · {t("commentOptional")}</span>}
            </label>
            <textarea
              id={fieldId}
              value={comment}
              onChange={(e) => {
                setComment(e.target.value);
                if (error) setError(null);
              }}
              maxLength={RESOLVE_COMMENT_MAX}
              rows={3}
              aria-invalid={!!error || undefined}
              aria-describedby={error ? `${fieldId}-error` : undefined}
              className="block min-h-24 w-full rounded-xl border border-input bg-card px-4 py-3 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35 aria-invalid:border-destructive"
            />
            {error && (
              <p id={`${fieldId}-error`} role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={() => setOpen(false)}>
              {tc("cancel")}
            </Button>
            <Button type="submit" variant={reject ? "destructive" : "default"} className="h-11 rounded-xl" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {reject ? t("confirmReject") : t("confirmDone")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
