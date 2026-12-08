"use client";

import { Eye, Hand } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { DemoContentBadge } from "@/components/ai-badge";
import { fireflySequence } from "@/lib/kid/rng";
import { FIREFLY_RULES } from "@/lib/kid/rules";
import { sounds } from "@/lib/kid/sounds";
import type { KidLang, KidSequenceGame, KidStation } from "@/lib/kid/types";
import { voice } from "@/lib/voice";
import { cn } from "@/lib/utils";
import { KidCoachStage } from "../kid-coach-stage";
import { FireflyArt } from "../kid-icons";
import { useFocusOnMount } from "../use-kid-focus";
import { GameListenButton } from "./game-listen";
import { GameResult } from "./game-result";

type Phase = "intro" | "watch" | "input" | "feedback" | "sending" | "result";

function localStars(maxChain: number, starsAt: [number, number]): number {
  return maxChain >= starsAt[1] ? 3 : maxChain >= starsAt[0] ? 2 : 1;
}

/**
 * «Светлячки» (зрительно-пространственная память, поле 3×3). Ведущий — светлячок.
 * Светлячки загораются по одному (~0,7 с, пауза ~0,4 с — реже 1 раза в секунду), ребёнок повторяет касаниями.
 * Удача — цепочка растёт (с 2); промах — «Попробуем ещё раз!» на той же длине.
 * Конец: 2 промаха подряд на одной длине, цепочка 7 или 10 попыток. На сервер — {maxChain, attempts}.
 * Правило и подсказки по ходу («Смотри», «Твоя очередь!», «Попробуем ещё раз!», «Здорово!») озвучиваются:
 * ребёнок 4–5 лет может не читать. У правила есть «Послушать ещё раз».
 */
export function FirefliesGame({
  station,
  game,
  lang,
  onStarted,
  onFinish,
  onNext,
}: {
  station: KidStation;
  game: KidSequenceGame;
  lang: KidLang;
  onStarted: () => void;
  onFinish: (maxChain: number, attempts: number) => Promise<number | null>;
  onNext: () => void;
}) {
  const t = useTranslations("kid.games");
  const intro = t("fireflies.intro");
  const watchText = t("fireflies.watch");
  const yourTurnText = t("fireflies.yourTurn");
  const [phase, setPhase] = useState<Phase>("intro");
  const [chain, setChain] = useState<number>(FIREFLY_RULES.startChain);
  const [attempt, setAttempt] = useState(0);
  const [lit, setLit] = useState<number | null>(null);
  const [tapped, setTapped] = useState<number | null>(null);
  const [message, setMessage] = useState<"great" | "again" | null>(null);
  const [stars, setStars] = useState<number | null>(null);
  const progress = useRef({ index: 0, slips: 0, maxChain: 0 });
  const final = useRef<{ maxChain: number; attempts: number } | null>(null);
  const submitted = useRef(false);
  const timers = useRef<number[]>([]);
  const startRef = useRef<HTMLButtonElement>(null);
  const firstCellRef = useRef<HTMLButtonElement>(null);
  useFocusOnMount(startRef, phase === "intro");
  useFocusOnMount(firstCellRef, phase === "input");

  /** Короткая подсказка голосом (уважает выключенный звук; тихий режим голос не выключает). */
  const say = useCallback((text: string, key: string) => void voice.speak(text, { lang, key }), [lang]);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  useEffect(() => {
    const list = timers.current;
    return () => list.forEach((id) => window.clearTimeout(id));
  }, []);

  useEffect(() => {
    if (phase !== "intro") return;
    const id = window.setTimeout(() => void voice.speak(intro, { lang, key: "game.fireflies.intro" }), 300);
    return () => window.clearTimeout(id);
  }, [phase, intro, lang]);

  // Показ цепочки: светлячки загораются по одному.
  useEffect(() => {
    if (phase !== "watch") return;
    const seq = fireflySequence(game.seed, attempt, chain, FIREFLY_RULES.cells);
    let i = 0;
    let timer = 0;
    say(watchText, "game.fireflies.watch");
    const step = () => {
      if (i >= seq.length) {
        setLit(null);
        progress.current.index = 0;
        setPhase("input");
        say(yourTurnText, "game.fireflies.yourTurn");
        return;
      }
      setLit(seq[i] ?? null);
      timer = window.setTimeout(() => {
        setLit(null);
        i += 1;
        timer = window.setTimeout(step, FIREFLY_RULES.gapMs);
      }, FIREFLY_RULES.onMs);
    };
    timer = window.setTimeout(step, FIREFLY_RULES.leadMs);
    return () => window.clearTimeout(timer);
  }, [phase, attempt, chain, game.seed, say, watchText, yourTurnText]);

  // Итог → сервер (один раз).
  useEffect(() => {
    if (phase !== "sending" || submitted.current || !final.current) return;
    submitted.current = true;
    const { maxChain, attempts } = final.current;
    const starsAt = game.starsAt;
    void onFinish(maxChain, attempts).then((s) => {
      setStars(s ?? localStars(maxChain, starsAt));
      setPhase("result");
    });
  }, [phase, onFinish, game.starsAt]);

  const finish = (maxChain: number, attempts: number) => {
    final.current = { maxChain, attempts };
    later(() => setPhase("sending"), 1300);
  };

  const onCell = (cell: number) => {
    if (phase !== "input") return;
    const seq = fireflySequence(game.seed, attempt, chain, FIREFLY_RULES.cells);
    setTapped(cell);
    later(() => setTapped((c) => (c === cell ? null : c)), FIREFLY_RULES.tapGlowMs);
    const p = progress.current;
    const attemptsDone = attempt + 1;

    if (cell === seq[p.index]) {
      p.index += 1;
      if (p.index < seq.length) return;
      // Вся цепочка повторена.
      p.maxChain = Math.max(p.maxChain, chain);
      p.slips = 0;
      sounds.sparkle();
      setMessage("great");
      setPhase("feedback");
      say(t("fireflies.great"), "game.fireflies.great");
      if (chain >= FIREFLY_RULES.maxChain || attemptsDone >= FIREFLY_RULES.maxAttempts) {
        finish(p.maxChain, attemptsDone);
        return;
      }
      later(() => {
        setMessage(null);
        setChain((c) => c + 1);
        setAttempt(attemptsDone);
        setPhase("watch");
      }, 1300);
      return;
    }

    // Промах: мягко, на той же длине.
    p.slips += 1;
    sounds.soft();
    setMessage("again");
    setPhase("feedback");
    if (p.slips >= FIREFLY_RULES.slipsToStop || attemptsDone >= FIREFLY_RULES.maxAttempts) {
      finish(p.maxChain, attemptsDone);
      return;
    }
    say(t("fireflies.again"), "game.fireflies.again");
    later(() => {
      setMessage(null);
      setAttempt(attemptsDone);
      setPhase("watch");
    }, 1500);
  };

  const start = () => {
    sounds.tap();
    voice.cancel();
    onStarted();
    setPhase("watch");
  };

  const board = phase === "watch" || phase === "input" || phase === "feedback";
  const status =
    message === "great"
      ? t("fireflies.great")
      : message === "again"
        ? t("fireflies.again")
        : phase === "input"
          ? t("fireflies.yourTurn")
          : t("fireflies.watch");

  return (
    <div
      data-testid="game-root"
      data-game="sequence"
      className="kid-fade absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_50%_28%,#2d5c56_0%,#1d403c_55%,#14302d_100%)] text-[#fff6ea]"
    >
      {phase === "intro" && (
        <div className="absolute inset-0 overflow-y-auto">
          <div className="flex min-h-full flex-col items-center justify-center gap-5 px-5 pt-[calc(max(env(safe-area-inset-top),12px)+60px)] pb-6 landscape:flex-row landscape:gap-[5vw] [@media(max-height:500px)]:gap-3 [@media(max-height:500px)]:pt-[calc(max(env(safe-area-inset-top),6px)+50px)] [@media(max-height:500px)]:pb-3">
            <KidCoachStage
              coach={station.coach}
              media={station.media}
              priority
              className="aspect-[4/5] w-[min(56vw,30vh,300px)] shrink-0 p-[6%] landscape:w-[min(30vw,62vh,380px)] [@media(max-height:500px)]:w-[min(26vw,58vh)]"
            >
              <DemoContentBadge className="absolute bottom-3 left-4 z-[2] opacity-80" />
            </KidCoachStage>
            <div className="flex w-full max-w-[540px] flex-col items-center gap-5 text-center [@media(max-height:500px)]:gap-3">
              <div className="flex items-center justify-center gap-3">
                <h1 className="font-display text-[clamp(2rem,2.6vw+1.2rem,3.2rem)] leading-tight font-bold [@media(max-height:500px)]:text-[1.6rem]">{t("fireflies.title")}</h1>
                <GameListenButton text={intro} voiceKey="game.fireflies.intro" lang={lang} />
              </div>
              <div className="flex items-center gap-3 [@media(max-height:500px)]:hidden" aria-hidden>
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={cn(
                      "grid size-16 place-items-center rounded-full",
                      i === 1 ? "bg-[radial-gradient(circle,#fff3c4,#ffc94d_55%,#e89a2c)] shadow-[0_0_28px_8px_rgb(255_200_80/0.45)]" : "bg-[#2c5f59]",
                    )}
                  >
                    {i === 1 && <FireflyArt className="size-12" />}
                  </span>
                ))}
              </div>
              <p className="text-[clamp(1.15rem,0.6vw+1rem,1.5rem)] font-medium text-[#fff6ea]/90 [@media(max-height:500px)]:text-base">{intro}</p>
              <button
                ref={startRef}
                type="button"
                data-testid="game-start"
                onClick={start}
                className="kid-btn kid-btn-primary min-h-24 min-w-[min(72vw,300px)] px-12 text-[clamp(1.9rem,2vw+1.2rem,2.6rem)] [@media(max-height:500px)]:min-h-20 [@media(max-height:500px)]:text-[1.7rem]"
              >
                {t("start")}
              </button>
            </div>
          </div>
        </div>
      )}

      {board && (
        <div className="absolute inset-0 flex flex-col items-center px-4 pt-[calc(max(env(safe-area-inset-top),12px)+64px)] pb-[max(env(safe-area-inset-bottom),20px)] landscape:flex-row landscape:justify-center landscape:gap-[5vw]">
          <div className="flex flex-col items-center gap-3 landscape:w-[min(30vw,320px)]">
            <p
              role="status"
              aria-live="polite"
              className={cn(
                "flex min-h-14 items-center gap-3 font-display text-[clamp(1.6rem,1.6vw+1.1rem,2.4rem)] font-bold",
                message === "great" ? "text-[#ffe3a3]" : "text-[#fff6ea]",
              )}
            >
              {phase === "watch" && !message && <Eye className="size-8 shrink-0" aria-hidden />}
              {phase === "input" && !message && <Hand className="size-8 shrink-0" aria-hidden />}
              {status}
            </p>
            <div className="flex items-center gap-1" aria-label={t("fireflies.chain", { n: chain })} role="img">
              {Array.from({ length: chain }, (_, i) => (
                <FireflyArt key={i} className="size-9" />
              ))}
            </div>
          </div>
          <div className="grid min-h-0 w-full flex-1 place-items-center landscape:w-auto landscape:flex-none">
            <div className="grid aspect-square w-[min(88vw,58dvh,560px)] grid-cols-3 gap-[4%] landscape:w-[min(52vw,72dvh,560px)]">
              {Array.from({ length: FIREFLY_RULES.cells }, (_, cell) => {
                const on = lit === cell || tapped === cell;
                return (
                  <button
                    key={cell}
                    ref={cell === 0 ? firstCellRef : undefined}
                    type="button"
                    data-testid={`firefly-cell-${cell}`}
                    data-on={on ? "true" : undefined}
                    aria-label={t("fireflies.cell", { n: cell + 1 })}
                    disabled={phase !== "input"}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onCell(cell);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onCell(cell);
                      }
                    }}
                    className={cn(
                      "kid-firefly-cell relative aspect-square touch-none rounded-full",
                      on
                        ? "scale-[1.04] bg-[radial-gradient(circle,#fff6d2_0%,#ffd060_52%,#ec9f33_100%)] shadow-[0_0_44px_14px_rgb(255_196_80/0.5)]"
                        : "bg-[#2c5f59] shadow-[inset_0_-7px_0_rgb(0_0_0/0.2),inset_0_4px_0_rgb(255_255_255/0.07),0_8px_18px_rgb(0_0_0/0.25)]",
                    )}
                  >
                    <span aria-hidden className="absolute inset-[9%] rounded-full border-2 border-dashed border-[#fff6ea]/15" />
                    <FireflyArt className={cn("kid-firefly-glow absolute inset-[14%]", on ? "opacity-100" : "opacity-0")} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {(phase === "sending" || phase === "result") && (
        <GameResult coach={station.coach} stars={phase === "result" ? stars : null} lang={lang} dark onNext={onNext} />
      )}
    </div>
  );
}
