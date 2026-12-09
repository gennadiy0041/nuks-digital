"use client";

import { useState, useTransition } from "react";
import { Clock, Gamepad2, KeyRound, Loader2, RotateCcw, Scale, Target } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { saveSettingsAction } from "@/app/app/settings/actions";
import { LabeledSlider } from "@/components/cabinet/labeled-slider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type WeightKey = "need" | "diff" | "var" | "eng";
const WEIGHT_KEYS: WeightKey[] = ["need", "diff", "var", "eng"];
const WEIGHT_LABEL: Record<WeightKey, { label: string; hint: string }> = {
  need: { label: "settings.weightNeed", hint: "settings.weightNeedHint" },
  diff: { label: "settings.weightDiff", hint: "settings.weightDiffHint" },
  var: { label: "settings.weightVar", hint: "settings.weightVarHint" },
  eng: { label: "settings.weightEng", hint: "settings.weightEngHint" },
};

const WEIGHT_COLOR: Record<WeightKey, string> = { need: "bg-primary", diff: "bg-denim", var: "bg-olive", eng: "bg-mustard" };

export interface SettingsValue {
  weights: Record<WeightKey, number>;
  target: number;
  sessionMin: number;
  gamification: boolean;
  showScores: boolean;
  kidExitPin: string;
}

/** Вес с двумя знаками: «0,40» (ru, kk), «0.40» (en). */
function decimal(x: number, locale: string, digits = 2): string {
  return formatNumber(x, locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function Card({
  icon: Icon,
  title,
  titleId,
  text,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  titleId?: string;
  text?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-7">
      <div className="mb-5 flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-peach-soft text-primary" aria-hidden>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 space-y-1">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          {text && <p className="text-sm text-muted-foreground">{text}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

/** Настройки подбора AI-модуля, детского режима и отображения. Сохраняются в lib/dal/settings.ts. */
export function SettingsForm({ initial, defaults }: { initial: SettingsValue; defaults: Omit<SettingsValue, "kidExitPin"> }) {
  const t = useTranslations("cabinet");
  const locale = useLocale();
  const [value, setValue] = useState<SettingsValue>(initial);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const sum = WEIGHT_KEYS.reduce((s, k) => s + value.weights[k], 0);
  const share = (k: WeightKey) => (sum > 0 ? Math.round((value.weights[k] / sum) * 100) : 0);
  const targetPct = Math.round(value.target * 100);
  const lo = Math.max(0, targetPct - 10);
  const hi = Math.min(100, targetPct + 10);

  function set<K extends keyof SettingsValue>(key: K, v: SettingsValue[K]) {
    setValue((s) => ({ ...s, [key]: v }));
  }

  function reset() {
    setValue((s) => ({ ...s, ...defaults, weights: { ...defaults.weights } }));
    setPinError(null);
    toast.info(t("settings.resetDone"));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4}$/.test(value.kidExitPin)) {
      setPinError(t("settings.pinInvalid"));
      requestAnimationFrame(() => document.getElementById("kid-pin")?.focus());
      return;
    }
    if (sum <= 0) {
      toast.error(t("settings.weightsZero"));
      return;
    }
    setPinError(null);
    startTransition(async () => {
      const res = await saveSettingsAction(value);
      if (res.ok) {
        toast.success(t("settings.saved"));
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <Card icon={Scale} title={t("settings.weightsTitle")} text={t("settings.weightsText")}>
        <div className="space-y-5">
          {WEIGHT_KEYS.map((k) => (
            <div key={k}>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p id={`w-${k}`} className="font-medium">
                    <span className={cn("mr-2 inline-block size-2.5 rounded-full align-[0.05em]", WEIGHT_COLOR[k])} aria-hidden />
                    {t(WEIGHT_LABEL[k].label)}
                  </p>
                  <p className="text-sm text-muted-foreground">{t(WEIGHT_LABEL[k].hint)}</p>
                </div>
                <p className="shrink-0 text-right text-sm tabular-nums">
                  <span className="block text-base font-semibold">{t("settings.share", { value: share(k) })}</span>
                  <span className="block text-muted-foreground">{t("settings.weightValue", { value: decimal(value.weights[k], locale) })}</span>
                </p>
              </div>
              <LabeledSlider
                labelledBy={`w-${k}`}
                value={value.weights[k]}
                min={0}
                max={1}
                step={0.05}
                onChange={(v) => set("weights", { ...value.weights, [k]: Math.round(v * 100) / 100 })}
                valueText={t("settings.share", { value: share(k) })}
              />
            </div>
          ))}
          {sum <= 0 && <p className="text-sm font-medium text-destructive">{t("settings.weightsZero")}</p>}
          {/* Доли весов одной полосой: подписи — в строках выше, цвет здесь лишь повторяет порядок */}
          <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            {WEIGHT_KEYS.map((k) => (
              <div key={k} className={cn("h-full border-r-2 border-card last:border-r-0", WEIGHT_COLOR[k])} style={{ width: `${share(k)}%` }} />
            ))}
          </div>
        </div>
      </Card>

      <Card icon={Target} title={t("settings.targetTitle")} titleId="target-label" text={t("settings.targetText")}>
        <p className="flex flex-wrap items-baseline gap-x-3 tabular-nums">
          <span className="font-display text-2xl font-bold">{t("settings.targetValue", { value: targetPct })}</span>
          <span className="text-sm text-muted-foreground">{t("settings.targetZone", { lo, hi })}</span>
        </p>
        <LabeledSlider
          labelledBy="target-label"
          value={value.target}
          min={0.5}
          max={0.9}
          step={0.05}
          onChange={(v) => set("target", Math.round(v * 100) / 100)}
          valueText={`${t("settings.targetValue", { value: targetPct })}, ${t("settings.targetZone", { lo, hi })}`}
        />
        <p className="text-xs text-muted-foreground">{t("settings.recommended", { value: t("settings.targetValue", { value: Math.round(defaults.target * 100) }) })}</p>
      </Card>

      <Card icon={Clock} title={t("settings.lessonTitle")} titleId="lesson-label" text={t("settings.lessonText")}>
        <p className="font-display text-2xl font-bold tabular-nums">{t("settings.lessonValue", { value: value.sessionMin })}</p>
        <LabeledSlider
          labelledBy="lesson-label"
          value={value.sessionMin}
          min={10}
          max={60}
          step={5}
          onChange={(v) => set("sessionMin", Math.round(v))}
          valueText={t("settings.lessonValue", { value: value.sessionMin })}
        />
        <p className="text-xs text-muted-foreground">{t("settings.recommended", { value: t("settings.lessonValue", { value: defaults.sessionMin }) })}</p>
      </Card>

      <Card icon={Gamepad2} title={t("settings.displayTitle")}>
        <div className="divide-y">
          <div className="flex items-start justify-between gap-4 pb-4">
            <div className="min-w-0">
              <Label htmlFor="gamification" className="text-[15px]">
                {t("settings.gamification")}
              </Label>
              <p id="gamification-hint" className="mt-1 text-sm text-muted-foreground">
                {t("settings.gamificationHint")}
              </p>
            </div>
            <Switch
              id="gamification"
              checked={value.gamification}
              onCheckedChange={(v) => set("gamification", v)}
              aria-describedby="gamification-hint"
              className="mt-1.5 mr-1 shrink-0 origin-right scale-125"
            />
          </div>
          <div className="flex items-start justify-between gap-4 pt-4">
            <div className="min-w-0">
              <Label htmlFor="show-scores" className="text-[15px]">
                {t("settings.showScores")}
              </Label>
              <p id="show-scores-hint" className="mt-1 text-sm text-muted-foreground">
                {t("settings.showScoresHint")}
              </p>
            </div>
            <Switch
              id="show-scores"
              checked={value.showScores}
              onCheckedChange={(v) => set("showScores", v)}
              aria-describedby="show-scores-hint"
              className="mt-1.5 mr-1 shrink-0 origin-right scale-125"
            />
          </div>
        </div>
      </Card>

      <Card icon={KeyRound} title={t("settings.pinLabel")} text={t("settings.pinHint")}>
        <Label htmlFor="kid-pin" className="sr-only">
          {t("settings.pinLabel")}
        </Label>
        <Input
          id="kid-pin"
          value={value.kidExitPin}
          onChange={(e) => set("kidExitPin", e.target.value.replace(/\D/g, "").slice(0, 4))}
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          aria-invalid={!!pinError}
          aria-describedby={pinError ? "kid-pin-error" : undefined}
          className="h-14 w-40 rounded-xl bg-card text-center font-display text-2xl tracking-[0.5em]"
        />
        {pinError && (
          <p id="kid-pin-error" className="mt-2 text-sm font-medium text-destructive">
            {pinError}
          </p>
        )}
      </Card>

      <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.75rem)] z-20 lg:bottom-4">
        <div className="flex flex-col-reverse gap-2 rounded-2xl border bg-card/95 p-3 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <Button type="button" variant="ghost" onClick={reset} className="h-11 rounded-xl px-4">
            <RotateCcw className="size-4" aria-hidden />
            {t("settings.reset")}
          </Button>
          <Button type="submit" className="h-12 rounded-xl px-6 text-base" disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {pending ? t("common.saving") : t("settings.save")}
          </Button>
        </div>
      </div>
    </form>
  );
}
