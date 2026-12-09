"use client";

import type { CoachKey } from "@nuks/engine";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { CoachImage } from "@/components/coach-image";
import { coachName } from "@/lib/coaches";
import { sounds } from "@/lib/kid/sounds";
import type { KidLang } from "@/lib/kid/types";
import { voice } from "@/lib/voice";
import { cn } from "@/lib/utils";
import { StarIcon } from "../kid-icons";
import { useFocusOnMount } from "../use-kid-focus";

/** Итог мини-игры для ребёнка: 1–3 звезды и похвала, без процентов и без «пустых» звёзд. */
export function GameResult({
  coach,
  stars,
  lang,
  dark = false,
  onNext,
}: {
  coach: CoachKey;
  /** null — результат ещё считается на сервере */
  stars: number | null;
  lang: KidLang;
  dark?: boolean;
  onNext: () => void;
}) {
  const t = useTranslations("kid.games");
  const locale = useLocale();
  const phrase = t("result");
  const ready = stars !== null;
  const nextRef = useRef<HTMLButtonElement>(null);
  useFocusOnMount(nextRef, ready);

  useEffect(() => {
    if (!ready) return;
    sounds.success();
    void voice.speak(phrase, { lang, key: "kid.game.result" });
  }, [ready, phrase, lang]);

  return (
    <div className="kid-fade absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 pt-[calc(max(env(safe-area-inset-top),12px)+60px)] pb-[max(env(safe-area-inset-bottom),24px)] landscape:flex-row landscape:gap-[5vw]">
      <div className="relative w-[min(46vw,30vh,280px)] landscape:w-[min(24vw,48vh,320px)]">
        <div
          aria-hidden
          className={cn(
            "kid-halo absolute -inset-[10%] rounded-full",
            dark
              ? "bg-[radial-gradient(closest-side,rgba(255,214,110,0.35),rgba(255,214,110,0))]"
              : "bg-[radial-gradient(closest-side,#fff3dc,rgba(255,243,220,0))]",
          )}
        />
        <div className={cn("relative", ready && "animate-coach-hop")}>
          <CoachImage coach={coach} alt={coachName(coach, locale)} sizes="(orientation: landscape) 24vw, 46vw" />
        </div>
      </div>
      <div className="flex flex-col items-center gap-5">
        <div className="flex min-h-[96px] items-center gap-3" aria-hidden={!ready}>
          {ready &&
            Array.from({ length: Math.max(1, Math.min(3, stars)) }, (_, i) => (
              <StarIcon
                key={i}
                size={96}
                className="kid-star-in drop-shadow-[0_6px_10px_rgb(0_0_0/0.25)]"
                style={{ animationDelay: `${0.1 + i * 0.25}s` }}
              />
            ))}
        </div>
        {ready && (
          <p role="status" className={cn("kid-pop font-display text-[clamp(2.2rem,3vw+1.2rem,3.6rem)] font-bold", dark ? "text-[#ffe3a3]" : "text-[#a8533a]")}>
            {phrase}
            <span className="sr-only"> {t("stars", { count: stars })}</span>
          </p>
        )}
        <button
          ref={nextRef}
          type="button"
          data-testid="game-next"
          disabled={!ready}
          onClick={onNext}
          className="kid-btn kid-btn-primary min-h-24 min-w-[min(70vw,300px)] px-12 text-[clamp(1.9rem,2vw+1.2rem,2.6rem)]"
        >
          {t("next")}
        </button>
      </div>
    </div>
  );
}
