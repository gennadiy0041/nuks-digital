"use client";

import { Volume2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { DemoContentBadge } from "@/components/ai-badge";
import { coachName } from "@/lib/coaches";
import type { KidLang, KidStation as Station } from "@/lib/kid/types";
import { voice } from "@/lib/voice";
import { useSpeaking, useVoiceSource } from "@/lib/voice/use-voice";
import { cn } from "@/lib/utils";
import { KidCoachStage } from "./kid-coach-stage";
import { KidTimerRing } from "./kid-timer-ring";
import { useFocusOnMount } from "./use-kid-focus";

interface Phrase {
  text: string;
  key: string;
}

/**
 * Станция: тренер на карточке, название и одна короткая детская фраза — что делать и когда нажать «Готово!».
 * Инструкция каталога — протокол для специалиста (подготовка, подходы, «Специалист бросает мяч…»), её ведёт взрослый
 * по своему экрану; ребёнку она не показывается и не озвучивается.
 * Озвучка один раз при входе (если звук включён) и «Послушать ещё раз» (играет и при выключенном звуке — по нажатию),
 * спокойный таймер-кольцо и большая кнопка «Готово!». Компонент монтируется заново для каждой станции (key = position).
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
  const locale = useLocale();
  const speaking = useSpeaking();
  const hint = t("hint");
  const phrases = useMemo<Phrase[]>(
    () => [
      { text: station.name, key: `${station.exerciseId}.name` },
      { text: hint, key: "kid.station.hint" },
    ],
    [station.name, station.exerciseId, hint],
  );
  const hasVoice = useVoiceSource(lang, "kid.station.hint");
  const timers = useRef<number[]>([]);
  const doneRef = useRef<HTMLButtonElement>(null);
  useFocusOnMount(doneRef);

  /** Таймеры паузы между фразами (массив не пересоздаётся — его можно очищать из cleanup эффекта). */
  const clearTimers = useCallback(() => {
    const list = timers.current;
    list.forEach((id) => window.clearTimeout(id));
    list.length = 0;
  }, []);

  /** Название, пауза, детская фраза. `force` — по нажатию «Послушать ещё раз», даже при выключенном звуке. */
  const narrate = useCallback(
    (force: boolean) => {
      clearTimers();
      let i = 0;
      const run = () => {
        const phrase = phrases[i];
        if (!phrase) return;
        void voice.speak(phrase.text, {
          lang,
          key: phrase.key,
          force,
          onEnd: () => {
            i += 1;
            if (phrases[i]) timers.current.push(window.setTimeout(run, 450));
          },
        });
      };
      run();
    },
    [phrases, lang, clearTimers],
  );

  useEffect(() => {
    // Озвучка один раз при входе на станцию.
    const id = window.setTimeout(() => narrate(false), 350);
    return () => {
      window.clearTimeout(id);
      clearTimers();
      voice.cancel();
    };
  }, [narrate, clearTimers]);


  return (
    <div className="kid-fade absolute inset-0 flex flex-col gap-3 px-4 pt-[calc(max(env(safe-area-inset-top),12px)+60px)] [@media(max-height:500px)]:pt-[calc(max(env(safe-area-inset-top),8px)+58px)] [@media(max-height:500px)]:pb-2 pb-[max(env(safe-area-inset-bottom),14px)] sm:gap-4 sm:px-6 landscape:flex-row landscape:gap-6 landscape:pt-[calc(max(env(safe-area-inset-top),12px)+64px)] landscape:pb-[max(env(safe-area-inset-bottom),20px)] lg:landscape:gap-10 lg:landscape:px-10">
      <KidCoachStage
        coach={station.coach}
        media={station.media}
        label={t("coachLabel", { coach: coachName(station.coach, locale) })}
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

        <p
          data-testid="kid-hint"
          className="mt-2 text-[clamp(1.3rem,1.5vw+0.95rem,2.1rem)] leading-[1.3] font-medium text-pretty text-kid-ink/90 sm:mt-3 [@media(max-height:500px)]:mt-1 [@media(max-height:500px)]:text-[1.1rem]"
        >
          {hint}
        </p>

        <div className="mt-4 flex items-center gap-3 sm:gap-4 [@media(max-height:500px)]:mt-2 [@media(orientation:landscape)_and_(min-height:600px)]:flex-col [@media(orientation:landscape)_and_(min-height:600px)]:items-stretch">
          {hasVoice && (
            <button
              type="button"
              data-testid="kid-listen"
              onClick={() => narrate(true)}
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
            ref={doneRef}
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
