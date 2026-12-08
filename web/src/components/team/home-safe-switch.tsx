"use client";

import { useState, useTransition } from "react";
import { Loader2, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { setHomeSafeAction } from "@/app/app/team/exercises/actions";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export interface HomeSafeSwitchProps {
  exerciseId: string;
  name: string;
  homeSafe: boolean;
  /** Высокая интенсивность или вестибулярная нагрузка — разрешение только через явное подтверждение. */
  risky: { high: boolean; vestibular: boolean };
  activeTasks: number;
}

/**
 * Переключатель «Можно давать домой». Строка целиком — цель касания (≥ 44 px).
 * Включение упражнений высокой интенсивности или с вестибулярной нагрузкой — через диалог с подтверждением,
 * выключение при действующих заданиях — через предупреждение, что задания снимутся.
 */
export function HomeSafeSwitch({ exerciseId, name, homeSafe, risky, activeTasks }: HomeSafeSwitchProps) {
  const t = useTranslations("team.exercises");
  const tc = useTranslations("team.common");
  const [checked, setChecked] = useState(homeSafe);
  // Данные с сервера обновились (другой руководитель изменил решение) — показываем их.
  const [serverValue, setServerValue] = useState(homeSafe);
  if (serverValue !== homeSafe) {
    setServerValue(homeSafe);
    setChecked(homeSafe);
  }
  const [confirmOn, setConfirmOn] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [pending, startTransition] = useTransition();
  const switchId = `home-safe-${exerciseId}`;

  function save(next: boolean) {
    const prev = checked;
    setChecked(next);
    startTransition(async () => {
      const res = await setHomeSafeAction({ exerciseId, homeSafe: next });
      if (res.ok) {
        setConfirmOn(false);
        setConfirmOff(false);
        toast.success(
          next ? t("on", { name }) : res.deactivated > 0 ? t("offWithTasks", { name, count: res.deactivated }) : t("off", { name }),
        );
      } else {
        setChecked(prev);
        toast.error(res.error);
      }
    });
  }

  function onToggle(next: boolean) {
    if (pending) return;
    if (next && (risky.high || risky.vestibular)) {
      setAgreed(false);
      setConfirmOn(true);
      return;
    }
    if (!next && activeTasks > 0) {
      setConfirmOff(true);
      return;
    }
    save(next);
  }

  return (
    <>
      <label
        htmlFor={switchId}
        className={cn(
          "inline-flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm font-medium transition-colors",
          checked ? "border-success/40 bg-success-soft" : "border-border bg-card hover:bg-secondary/60",
        )}
      >
        <Switch
          id={switchId}
          checked={checked}
          onCheckedChange={onToggle}
          disabled={pending}
          aria-label={t("switchFor", { name })}
          data-testid="team-home-safe-switch"
          data-exercise-id={exerciseId}
          className="data-[state=checked]:bg-success"
        />
        <span>{t("switch")}</span>
        {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
      </label>

      <AlertDialog open={confirmOn} onOpenChange={(o) => !pending && setConfirmOn(o)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="leading-snug">{t("confirmTitle", { name })}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-left text-sm leading-relaxed text-muted-foreground">
                <p className="flex items-start gap-2 font-medium text-warning">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    {risky.high && t("confirmHigh")} {risky.vestibular && t("confirmVestibular")}
                  </span>
                </p>
                <p>{t("confirmText")}</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl bg-secondary/60 p-3.5 text-[15px] leading-snug">
            <Checkbox
              checked={agreed}
              onCheckedChange={(v) => setAgreed(v === true)}
              className="mt-0.5 size-5"
              data-testid="team-home-safe-agree"
            />
            <span>{t("confirmCheck")}</span>
          </label>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 rounded-xl" disabled={pending}>
              {tc("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-11 rounded-xl"
              disabled={!agreed || pending}
              data-testid="team-home-safe-confirm"
              onClick={(e) => {
                e.preventDefault();
                save(true);
              }}
            >
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {t("confirmAction")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmOff} onOpenChange={(o) => !pending && setConfirmOff(o)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="leading-snug">{t("offTitle", { name })}</AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed">{t("offText", { count: activeTasks })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 rounded-xl" disabled={pending}>
              {tc("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-11 rounded-xl"
              disabled={pending}
              data-testid="team-home-safe-off-confirm"
              onClick={(e) => {
                e.preventDefault();
                save(false);
              }}
            >
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {t("offAction")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
