"use client";

import { useState, useTransition } from "react";
import { Link2Off, Loader2, Trash2, UserRoundX } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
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
import { cn } from "@/lib/utils";

const ICONS = { unlink: Link2Off, user: UserRoundX, trash: Trash2 } as const;

/**
 * Кнопка действия с подтверждением (отозвать приглашение, закрыть доступ, убрать задание).
 * action — Server Action, уже привязанный к записи на сервере (.bind), тексты переведены на сервере.
 */
export function ConfirmAction({
  action,
  label,
  title,
  text,
  confirmLabel,
  successText,
  icon = "trash",
  testId,
  className,
  ariaLabel,
}: {
  action: () => Promise<{ ok: true } | { ok: false; error: string }>;
  label: string;
  title: string;
  text: string;
  confirmLabel: string;
  successText: string;
  icon?: keyof typeof ICONS;
  testId?: string;
  className?: string;
  /** Имя кнопки для скринридера с контекстом строки («Убрать: Кулак — ребро — ладонь»); начинается с видимого текста. */
  ariaLabel?: string;
}) {
  const tc = useTranslations("parent.common");
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const Icon = ICONS[icon];

  function run() {
    startTransition(async () => {
      try {
        const res = await action();
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        setOpen(false);
        toast.success(successText);
      } catch {
        toast.error(tc("networkError"));
      }
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          data-testid={testId}
          aria-label={ariaLabel}
          className={cn("h-11 rounded-xl px-3.5 text-sm text-foreground/90 hover:bg-danger-soft hover:text-destructive", className)}
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription className="leading-relaxed">{text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 rounded-xl">{tc("cancel")}</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            className="h-11 rounded-xl"
            onClick={run}
            disabled={pending}
            data-testid={testId ? `${testId}-confirm` : undefined}
          >
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Icon className="size-4" aria-hidden />}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
