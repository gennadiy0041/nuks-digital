"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** 125 → «2:05», 3725 → «1:02:05». */
export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/**
 * Обратный отсчёт длительности упражнения: старт, пауза, сброс. Ничего не мигает: по окончании — спокойная надпись.
 * Сбрасывается сменой key (новое упражнение).
 */
export function CountdownTimer({ durationSec, disabled = false }: { durationSec: number; disabled?: boolean }) {
  const t = useTranslations("lesson.run.timer");
  const [remaining, setRemaining] = useState(durationSec);
  const [running, setRunning] = useState(false);
  const endAt = useRef<number | null>(null);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      const end = endAt.current;
      if (end === null) return;
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        endAt.current = null;
        setRunning(false);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [running]);

  function start() {
    if (remaining <= 0) return;
    endAt.current = Date.now() + remaining * 1000;
    setRunning(true);
  }

  function pause() {
    const end = endAt.current;
    if (end !== null) setRemaining(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    endAt.current = null;
    setRunning(false);
  }

  function reset() {
    endAt.current = null;
    setRunning(false);
    setRemaining(durationSec);
  }

  const done = remaining === 0;
  const progress = durationSec > 0 ? 1 - remaining / durationSec : 0;
  const started = remaining < durationSec;

  return (
    <div
      role="group"
      aria-label={t("title")}
      className="flex w-full flex-col gap-3 rounded-2xl border bg-background p-4 sm:w-60"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-muted-foreground">{t("short")}</span>
        <span role="timer" className="font-display text-3xl font-bold tabular-nums sm:text-4xl">
          {formatClock(remaining)}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      <div className="flex gap-2">
        {running ? (
          <Button variant="secondary" className="h-11 flex-1 rounded-xl" onClick={pause}>
            <Pause aria-hidden />
            {t("pause")}
          </Button>
        ) : (
          <Button className="h-11 flex-1 rounded-xl" onClick={start} disabled={disabled || done}>
            <Play aria-hidden />
            {started && !done ? t("resume") : t("start")}
          </Button>
        )}
        <Button
          variant="outline"
          className="h-11 rounded-xl px-3"
          onClick={reset}
          disabled={!started && !running}
          aria-label={t("reset")}
          title={t("reset")}
        >
          <RotateCcw aria-hidden />
        </Button>
      </div>
      <p aria-live="polite" className={cn("text-sm font-medium text-success", !done && "sr-only")}>
        {done ? t("done") : ""}
      </p>
    </div>
  );
}

/** Сколько идёт занятие: тикает раз в секунду, на сервере не рендерится (нет рассинхрона гидратации). */
export function ElapsedClock({ since }: { since: string }) {
  const t = useTranslations("lesson.run");
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  if (now === null) return null;
  const sec = Math.max(0, Math.floor((now - Date.parse(since)) / 1000));
  return <span className="tabular-nums">{t("elapsed", { time: formatClock(sec) })}</span>;
}
