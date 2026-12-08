"use client";

import { ChevronLeft, ChevronRight, Volume2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DemoContentBadge } from "@/components/ai-badge";
import { COACHES } from "@/lib/coaches";
import type { KidLang, KidStation as Station } from "@/lib/kid/types";
import { useSoundOn } from "@/lib/kid/use-kid-state";
import { voice } from "@/lib/voice";
import { useSpeaking, useVoiceSource } from "@/lib/voice/use-voice";
import { cn } from "@/lib/utils";
import { KidCoachStage } from "./kid-coach-stage";
import { KidTimerRing } from "./kid-timer-ring";

interface Phrase {
  text: string;
  key: string;
  step: number;
}

/**
 * Станция: тренер на карточке, название, инструкция крупно по шагам (точки шагов),
 * озвучка один раз при входе и «Послушать ещё раз», спокойный таймер-кольцо и большая кнопка «Готово!».
 * Компонент монтируется заново для каждой станции (key = position).
 */
export function KidStationView({
  station,
  lang,
  onDone,
  busy,
}: {
  station: Station;
  lang: KidLang;
  onDone: () => void;
  busy: boolean;
}) {
  const t = useTranslations("kid.station");
  const soundOn = useSoundOn();
  const speaking = useSpeaking();
  // Ключ по содержимому: новый опрос состояния не перезапускает озвучку, если текст тот же.
  const stepsKey = station.steps.join("\u0001");
  const steps = useMemo(() => (stepsKey ? stepsKey.split("\u0001") : [station.name]), [stepsKey, station.name]);
  const phrases = useMemo<Phrase[]>(
    () => [
      { text: station.name, key: `${station.exerciseId}.name`, step: 0 },
      ...steps.map((s, i) => ({ text: s, key: `${station.exerciseId}.${i + 1}`, step: i })),
    ],
    [station.name, station.exerciseId, steps],
  );
  const hasVoice = useVoiceSource(lang, `${station.exerciseId}.1`) && soundOn;
  const [step, setStep] = useState(0);
  const timers = useRef<number[]>([]);

  /** Таймеры паузы между фразами (массив не пересоздаётся — его можно очищать из cleanup эффекта). */
  const clearTimers = useCallback(() => {
    const list = timers.current;
    list.forEach((id) => window.clearTimeout(id));
    list.length = 0;
  }, []);

  /** Читаем название и шаги по очереди; точка шага переходит вслед за голосом. */
  const narrate = useCallback(
    (from: number) => {
      clearTimers();
      let i = from;
      const run = () => {
        const phrase = phrases[i];
        if (!phrase) return;
        void voice.speak(phrase.text, {
          lang,
          key: phrase.key,
          onEnd: () => {
            i += 1;
            const next = phrases[i];
            if (!next) return;
            setStep(next.step);
            timers.current.push(window.setTimeout(run, 450));
          },
        });
      };
      run();
    },
    [phrases, lang, clearTimers],
  );

  useEffect(() => {
    // Озвучка один раз при входе на станцию.
    const id = window.setTimeout(() => narrate(0), 350);
    return () => {
      window.clearTimeout(id);
      clearTimers();
      voice.cancel();
    };
  }, [narrate, clearTimers]);

  const listenAgain = () => {
    clearTimers();
    setStep(0);
    narrate(0);
  };

  const goStep = (next: number) => {
    clearTimers();
    const target = Math.max(0, Math.min(steps.length - 1, next));
    setStep(target);
    const phrase = phrases[target + 1];
    if (phrase && soundOn) void voice.speak(phrase.text, { lang, key: phrase.key });
  };

  const coachName = COACHES[station.coach].name;

  return (
    <div className="kid-fade absolute inset-0 flex flex-col gap-3 px-4 pt-[calc(max(env(safe-area-inset-top),12px)+60px)] [@media(max-height:500px)]:pt-[calc(max(env(safe-area-inset-top),8px)+52px)] [@media(max-height:500px)]:pb-2 pb-[max(env(safe-area-inset-bottom),14px)] sm:gap-4 sm:px-6 landscape:flex-row landscape:gap-6 landscape:pt-[calc(max(env(safe-area-inset-top),12px)+64px)] landscape:pb-[max(env(safe-area-inset-bottom),20px)] lg:landscape:gap-10 lg:landscape:px-10">
      <KidCoachStage
        coach={station.coach}
        media={station.media}
        label={t("coachLabel", { coach: coachName })}
        priority
        className="min-h-[22vh] flex-1 p-[4%] pb-[3%] landscape:min-h-0 landscape:flex-none landscape:basis-[44%] landscape:self-stretch"
      >
        <div className="absolute top-3 right-3 z-[2] sm:top-4 sm:right-4">
          <KidTimerRing durationMin={station.durationMin} slot={station.slot} label={t("timer")} />
        </div>
        <DemoContentBadge className="absolute bottom-3 left-4 z-[2] opacity-80" />
      </KidCoachStage>

      <section className="flex flex-none flex-col landscape:min-h-0 landscape:flex-1 landscape:justify-center landscape:py-2">
        <h1 className="font-display text-[clamp(1.6rem,2.6vw+0.9rem,3rem)] leading-[1.1] font-bold text-balance [@media(max-height:500px)]:text-[1.45rem]">
          {station.name}
        </h1>

        {/* Высота под 3 строки зарезервирована: смена шага не двигает экран. */}
        <div className="mt-2 max-h-[6.6em] min-h-[3.95em] overflow-y-auto text-[clamp(1.3rem,1.5vw+0.95rem,2.1rem)] leading-[1.3] sm:mt-3 [@media(max-height:500px)]:mt-1 [@media(max-height:500px)]:max-h-[3.9em] [@media(max-height:500px)]:min-h-[2.6em] [@media(max-height:500px)]:text-[1.1rem]">
          <p key={step} aria-live="polite" className="kid-fade font-medium text-pretty text-kid-ink/90">
            {steps[step]}
          </p>
        </div>

        {steps.length > 1 && (
          <div className="mt-2 flex items-center justify-center gap-4 landscape:justify-start [@media(max-height:500px)]:mt-1">
            <button
              type="button"
              aria-label={t("prevStep")}
              disabled={step === 0}
              onClick={() => goStep(step - 1)}
              className="kid-key size-16 rounded-full disabled:opacity-35"
            >
              <ChevronLeft className="size-8" aria-hidden />
            </button>
            <div className="flex items-center gap-2.5" aria-hidden>
              {steps.map((_, i) => (
                <span
                  key={i}
                  className={cn(
                    "block rounded-full transition-all",
                    i === step ? "h-4 w-9 bg-[#a8533a]" : "size-4 bg-[#e3c2a3]",
                  )}
                />
              ))}
            </div>
            <span className="sr-only">{t("step", { n: step + 1, m: steps.length })}</span>
            <button
              type="button"
              aria-label={t("nextStep")}
              disabled={step === steps.length - 1}
              onClick={() => goStep(step + 1)}
              className="kid-key size-16 rounded-full disabled:opacity-35"
            >
              <ChevronRight className="size-8" aria-hidden />
            </button>
          </div>
        )}

        <div className="mt-4 flex items-center gap-3 sm:gap-4 [@media(max-height:500px)]:mt-2 [@media(orientation:landscape)_and_(min-height:600px)]:flex-col [@media(orientation:landscape)_and_(min-height:600px)]:items-stretch">
          {hasVoice && (
            <button
              type="button"
              data-testid="kid-listen"
              onClick={listenAgain}
              aria-label={t("listen")}
              className={cn(
                "kid-btn kid-btn-soft h-16 min-w-16 shrink-0 px-4 text-lg sm:px-6 [@media(orientation:landscape)_and_(min-height:600px)]:self-start",
                speaking && "bg-[#e9eff5]",
              )}
            >
              <Volume2 className="size-7 shrink-0" aria-hidden />
              <span className="hidden sm:inline [@media(max-height:500px)]:hidden">{t("listen")}</span>
            </button>
          )}
          <button
            type="button"
            data-testid="kid-done"
            onClick={onDone}
            disabled={busy}
            className="kid-btn kid-btn-primary h-24 flex-1 px-6 text-[clamp(1.9rem,3vw+0.6rem,2.8rem)] [@media(max-height:500px)]:h-20 [@media(max-height:500px)]:text-[1.7rem] [@media(orientation:landscape)_and_(min-height:600px)]:w-full [@media(orientation:landscape)_and_(min-height:600px)]:flex-none"
          >
            {t("done")}
          </button>
        </div>
      </section>
    </div>
  );
}
