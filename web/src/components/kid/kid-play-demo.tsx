"use client";

import { getExercise, GAME_THRESHOLDS, goNoGoSchedule, type CoachKey } from "@nuks/engine";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { CoachImage } from "@/components/coach-image";
import type { KidLang, KidStation } from "@/lib/kid/types";
import { FirefliesGame } from "./games/fireflies";
import { GoNoGoGame } from "./games/go-no-go";
import { FireflyArt } from "./kid-icons";
import { useFocusOnMount } from "./use-kid-focus";

type View = "menu" | "fireflies" | "gonogo";

/** Сиды демо-игр: фиксированные, чтобы последовательности не зависели от посетителя. */
const DEMO_SEED = 20261209;

function demoStation(exerciseId: string, fallback: CoachKey, name: string, game: KidStation["game"]): KidStation {
  return {
    position: 0,
    exerciseId,
    role: "game",
    slot: "game",
    name,
    durationMin: getExercise(exerciseId)?.durationMin ?? 3,
    coach: getExercise(exerciseId)?.coach ?? fallback,
    status: "current",
    done: false,
    game,
    media: null,
  };
}

/**
 * Мини-игры детского режима без входа: «Светлячки» и «Зоркий глаз» — те же компоненты, что в занятии,
 * только результат никуда не отправляется (звёзды считаются на устройстве). Для жюри и родителей:
 * увидеть детский экран в один клик, без занятия и планшета.
 */
export function KidPlayDemo() {
  const t = useTranslations("kid");
  const locale = useLocale();
  const lang: KidLang = locale === "kk" || locale === "en" ? locale : "ru";
  const [view, setView] = useState<View>("menu");
  const firstRef = useRef<HTMLButtonElement>(null);
  useFocusOnMount(firstRef, view === "menu");

  const back = () => setView("menu");
  const noop = () => {};

  if (view === "fireflies") {
    const station = demoStation("CG-MEM-01", "firefly", t("games.fireflies.title"), {
      kind: "sequence",
      seed: DEMO_SEED,
      starsAt: [GAME_THRESHOLDS.sequence.stars[0], GAME_THRESHOLDS.sequence.stars[1]],
    });
    return (
      <main className="absolute inset-0">
        <FirefliesGame
          station={station}
          game={station.game as Extract<KidStation["game"], { kind: "sequence" }>}
          lang={lang}
          onStarted={noop}
          onFinish={async () => null}
          onNext={back}
        />
      </main>
    );
  }

  if (view === "gonogo") {
    const station = demoStation("CG-ATT-01", "owl", t("games.gonogo.title"), {
      kind: "gonogo",
      schedule: goNoGoSchedule(DEMO_SEED),
      starsAt: [GAME_THRESHOLDS.gonogo.stars[0], GAME_THRESHOLDS.gonogo.stars[1]],
    });
    return (
      <main className="absolute inset-0">
        <GoNoGoGame
          station={station}
          game={station.game as Extract<KidStation["game"], { kind: "gonogo" }>}
          lang={lang}
          onStarted={noop}
          onFinish={async () => null}
          onNext={back}
        />
      </main>
    );
  }

  return (
    <main className="kid-fade absolute inset-0 overflow-y-auto" data-testid="kid-play">
      <div className="flex min-h-full flex-col items-center justify-center gap-[3vh] px-6 pt-[calc(max(env(safe-area-inset-top),12px)+12px)] pb-[max(env(safe-area-inset-bottom),24px)] landscape:flex-row landscape:gap-[6vw]">
        <div className="animate-coach-hop relative w-[min(46vw,30vh,260px)] shrink-0 landscape:w-[min(26vw,50vh,320px)]">
          <div aria-hidden className="absolute inset-x-[8%] bottom-0 h-[16%] rounded-[50%] bg-[#e9bd95]/60 blur-md" />
          <CoachImage coach="owl" breathe priority alt="" sizes="(orientation: landscape) 26vw, 46vw" className="relative" />
        </div>
        <div className="flex w-full max-w-[560px] flex-col items-center gap-4 text-center">
          <h1 className="font-display text-[clamp(2rem,4vw+1rem,3.4rem)] leading-tight font-bold text-balance">{t("play.title")}</h1>
          <p className="text-[clamp(1.1rem,1vw+0.9rem,1.5rem)] text-kid-ink/75">{t("play.lead")}</p>
          <div className="mt-2 flex w-full flex-col gap-4">
            <button
              ref={firstRef}
              type="button"
              data-testid="kid-play-fireflies"
              onClick={() => setView("fireflies")}
              className="kid-btn kid-btn-primary min-h-24 w-full gap-4 px-8 text-[clamp(1.6rem,3.2vw,2.3rem)]"
            >
              <span aria-hidden className="inline-flex size-14 shrink-0">
                <FireflyArt />
              </span>
              {t("games.fireflies.title")}
            </button>
            <button
              type="button"
              data-testid="kid-play-gonogo"
              onClick={() => setView("gonogo")}
              className="kid-btn kid-btn-denim min-h-24 w-full gap-4 px-8 text-[clamp(1.6rem,3.2vw,2.3rem)]"
            >
              <span aria-hidden className="text-[1.2em] leading-none">☀️</span>
              {t("games.gonogo.title")}
            </button>
          </div>
          <p className="mt-2 text-base text-kid-ink/70">{t("play.note")}</p>
          <Link href="/" className="inline-flex min-h-12 items-center rounded-xl px-3 text-base font-semibold text-kid-ink/70 underline underline-offset-4">
            {t("play.back")}
          </Link>
        </div>
      </div>
    </main>
  );
}
