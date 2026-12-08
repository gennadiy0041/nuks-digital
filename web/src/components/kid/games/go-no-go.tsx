"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { DemoContentBadge } from "@/components/ai-badge";
import { GONOGO_PRACTICE, GONOGO_TIMING, type GoNoGoSpeed } from "@/lib/kid/rules";
import { sounds } from "@/lib/kid/sounds";
import type { GoNoGoTrialInput, KidGoNoGoGame, KidLang, KidStation } from "@/lib/kid/types";
import { voice } from "@/lib/voice";
import { cn } from "@/lib/utils";
import { KidCoachStage } from "../kid-coach-stage";
import { CloudArt, SunArt } from "../kid-icons";
import { useFocusOnMount } from "../use-kid-focus";
import { GameListenButton } from "./game-listen";
import { GameResult } from "./game-result";

type Phase = "intro" | "practice" | "practiceDone" | "run" | "sending" | "result";

interface LiveTrial {
  onset: number;
  responded: boolean;
  rt: number | null;
  target: boolean;
}

/** Звёзды на случай, если сервер не ответил (те же пороги, что у сервера). */
function localStars(trials: GoNoGoTrialInput[], starsAt: [number, number]): number {
  if (trials.length === 0) return 1;
  const correct = trials.filter((t) => t.target === t.responded).length;
  const acc = correct / trials.length;
  return acc >= starsAt[1] - 1e-9 ? 3 : acc >= starsAt[0] - 1e-9 ? 2 : 1;
}

function Sparkles() {
  const spots = [
    { left: "4%", top: "10%", size: "16%", delay: "0s" },
    { left: "80%", top: "6%", size: "13%", delay: "0.08s" },
    { left: "86%", top: "70%", size: "15%", delay: "0.14s" },
    { left: "2%", top: "74%", size: "12%", delay: "0.05s" },
  ];
  return (
    <>
      {spots.map((s, i) => (
        <svg
          key={i}
          viewBox="0 0 100 100"
          aria-hidden
          className="kid-sparkle absolute"
          style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDelay: s.delay }}
        >
          <path d="M50 4 C 54 36 64 46 96 50 C 64 54 54 64 50 96 C 46 64 36 54 4 50 C 36 46 46 36 50 4 Z" fill="#f2b43c" />
        </svg>
      ))}
    </>
  );
}

/**
 * «Зоркий глаз» (go/no-go): солнышко — нажать, облачко — не нажимать. Ведущая — сова.
 * Взрослый выбирает темп; 3 тренировочных показа, затем 20 показов по расписанию занятия.
 * Попадание — солнышко улыбается и искрится; нажатие на облачко — оно просто уплывает; пропуск — ничего.
 * Правило озвучивается при входе (и по «Послушать ещё раз»), на тренировке каждый показ подсказан голосом
 * («Солнышко — нажми!», «Облачко — не нажимай»), как и «Получилось! Теперь играем.». В самой игре голоса нет —
 * он мешал бы реакции. Нажатие — касание поля, пробел или Enter на поле.
 * Сырые показы уходят на сервер, метрики считает сервер.
 */
export function GoNoGoGame({
  station,
  game,
  lang,
  onStarted,
  onFinish,
  onNext,
}: {
  station: KidStation;
  game: KidGoNoGoGame;
  lang: KidLang;
  onStarted: () => void;
  onFinish: (trials: GoNoGoTrialInput[]) => Promise<number | null>;
  onNext: () => void;
}) {
  const t = useTranslations("kid.games");
  const intro = t("gonogo.intro");
  const practiceSun = t("gonogo.practiceSun");
  const practiceCloud = t("gonogo.practiceCloud");
  const practiceDone = t("gonogo.practiceDone");
  const [phase, setPhase] = useState<Phase>("intro");
  const [speed, setSpeed] = useState<GoNoGoSpeed>("normal");
  const [stim, setStim] = useState<{ kind: "sun" | "cloud"; n: number } | null>(null);
  const [feedback, setFeedback] = useState<"hit" | "drift" | null>(null);
  const [shown, setShown] = useState(0);
  const [stars, setStars] = useState<number | null>(null);
  const live = useRef<LiveTrial | null>(null);
  const results = useRef<GoNoGoTrialInput[]>([]);
  const submitted = useRef(false);
  const startRef = useRef<HTMLButtonElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);
  const fieldRef = useRef<HTMLButtonElement>(null);
  const total = game.schedule.length;
  // Ключ по содержимому: новый опрос состояния (новый массив) не перезапускает идущую игру.
  const scheduleKey = game.schedule.map((t) => (t ? "1" : "0")).join("");

  // Правило озвучивается при входе в игру.
  useEffect(() => {
    if (phase !== "intro") return;
    const id = window.setTimeout(() => void voice.speak(intro, { lang, key: "game.gonogo.intro" }), 300);
    return () => window.clearTimeout(id);
  }, [phase, intro, lang]);

  // Тренировка пройдена — сказать об этом голосом.
  useEffect(() => {
    if (phase !== "practiceDone") return;
    void voice.speak(practiceDone, { lang, key: "game.gonogo.practiceDone" });
  }, [phase, practiceDone, lang]);

  useFocusOnMount(startRef, phase === "intro");
  useFocusOnMount(playRef, phase === "practiceDone");
  useFocusOnMount(fieldRef, phase === "practice" || phase === "run");

  // Показы: стимул → пауза → следующий.
  useEffect(() => {
    if (phase !== "practice" && phase !== "run") return;
    const running = phase === "run";
    const seq = running ? scheduleKey.split("").map((c) => c === "1") : GONOGO_PRACTICE;
    const timing = running ? GONOGO_TIMING[speed] : GONOGO_TIMING.slow;
    const out: GoNoGoTrialInput[] = [];
    let i = 0;
    let timer = 0;

    const show = () => {
      if (i >= seq.length) {
        live.current = null;
        if (running) {
          results.current = out;
          setPhase("sending");
        } else {
          setPhase("practiceDone");
        }
        return;
      }
      const target = seq[i] === true;
      live.current = { onset: performance.now(), responded: false, rt: null, target };
      setFeedback(null);
      setStim({ kind: target ? "sun" : "cloud", n: i });
      // На тренировке каждый показ подсказан голосом (у медленного темпа показ 2,2 с — фраза успевает).
      if (!running) {
        void voice.speak(target ? practiceSun : practiceCloud, {
          lang,
          key: target ? "game.gonogo.practiceSun" : "game.gonogo.practiceCloud",
        });
      }
      timer = window.setTimeout(() => {
        const cur = live.current;
        out.push({ target, responded: cur?.responded ?? false, rtMs: cur?.responded ? cur.rt : null });
        live.current = null;
        setStim(null);
        i += 1;
        if (running) setShown(i);
        timer = window.setTimeout(show, timing.blankMs);
      }, timing.stimulusMs);
    };

    timer = window.setTimeout(show, 1100);
    return () => {
      window.clearTimeout(timer);
      live.current = null;
    };
  }, [phase, speed, scheduleKey, practiceSun, practiceCloud, lang]);

  const respond = useCallback(() => {
    const cur = live.current;
    if (!cur || cur.responded) return;
    cur.responded = true;
    cur.rt = Math.round(performance.now() - cur.onset);
    if (cur.target) {
      setFeedback("hit");
      sounds.sparkle();
    } else {
      setFeedback("drift");
    }
  }, []);

  // Пробел — тоже нажатие.
  useEffect(() => {
    if (phase !== "practice" && phase !== "run") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        if (!e.repeat) respond();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, respond]);

  // Итог: сырые показы → сервер (один раз).
  useEffect(() => {
    if (phase !== "sending" || submitted.current) return;
    submitted.current = true;
    const trials = results.current;
    const starsAt = game.starsAt;
    void onFinish(trials).then((s) => {
      setStars(s ?? localStars(trials, starsAt));
      setPhase("result");
    });
  }, [phase, onFinish, game.starsAt]);

  const start = () => {
    sounds.tap();
    voice.cancel();
    onStarted();
    setPhase("practice");
  };

  const playing = phase === "practice" || phase === "run";

  return (
    <div
      data-testid="game-root"
      data-game="gonogo"
      className="kid-fade absolute inset-0 overflow-hidden bg-[linear-gradient(180deg,#e6eef5_0%,#f3ece3_62%,#f7dcc1_100%)]"
    >
      {phase === "intro" && (
        <div className="absolute inset-0 overflow-y-auto">
          <div className="flex min-h-full flex-col items-center justify-center gap-4 px-5 pt-[calc(max(env(safe-area-inset-top),12px)+60px)] pb-6 landscape:flex-row landscape:gap-[5vw] [@media(max-height:500px)]:gap-3 [@media(max-height:500px)]:pt-[calc(max(env(safe-area-inset-top),6px)+50px)] [@media(max-height:500px)]:pb-3">
            <KidCoachStage
              coach={station.coach}
              media={station.media}
              priority
              className="aspect-[4/5] w-[min(52vw,26vh,300px)] shrink-0 p-[5%] landscape:w-[min(30vw,62vh,380px)] [@media(max-height:500px)]:w-[min(26vw,58vh)] [@media(orientation:portrait)_and_(max-width:639px)]:w-[min(46vw,19vh)]"
            >
              <DemoContentBadge className="absolute bottom-3 left-4 z-[2] opacity-80" />
            </KidCoachStage>
            {/* Телефон в портрете: тренер меньше и плотнее отступы — «Начать» помещается без прокрутки. */}
            <div className="flex w-full max-w-[560px] flex-col items-center gap-4 text-center [@media(max-height:500px)]:gap-2 [@media(orientation:portrait)_and_(max-width:639px)]:gap-3">
              <div className="flex items-center justify-center gap-3">
                <h1 className="font-display text-[clamp(2rem,2.6vw+1.2rem,3.2rem)] leading-tight font-bold [@media(max-height:500px)]:text-[1.6rem]">{t("gonogo.title")}</h1>
                <GameListenButton text={intro} voiceKey="game.gonogo.intro" lang={lang} />
              </div>
              <div className="flex items-stretch justify-center gap-4 [@media(max-height:500px)]:gap-3">
                <div className="kid-card flex w-[min(40vw,200px)] flex-col items-center gap-1 px-3 pt-3 pb-3 [@media(max-height:500px)]:w-auto [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:justify-center [@media(max-height:500px)]:gap-2 [@media(max-height:500px)]:py-2 [@media(max-height:500px)]:pr-4">
                  <SunArt className="size-[min(24vw,104px)] shrink-0 [@media(max-height:500px)]:size-14" smiling />
                  <span className="font-display text-[clamp(0.95rem,1vw+0.6rem,1.15rem)] font-bold whitespace-nowrap text-[#8a5a12]">{t("gonogo.tap")}</span>
                </div>
                <div className="kid-card flex w-[min(40vw,200px)] flex-col items-center justify-end gap-1 px-3 pt-3 pb-3 [@media(max-height:500px)]:w-auto [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:justify-center [@media(max-height:500px)]:gap-2 [@media(max-height:500px)]:py-2 [@media(max-height:500px)]:pr-4">
                  <CloudArt className="aspect-[22/15] w-[min(30vw,128px)] shrink-0 [@media(max-height:500px)]:w-[72px]" />
                  <span className="font-display text-[clamp(0.95rem,1vw+0.6rem,1.15rem)] font-bold whitespace-nowrap text-[#3f5875]">{t("gonogo.noTap")}</span>
                </div>
              </div>
              <p className="text-[clamp(1.1rem,0.6vw+1rem,1.4rem)] font-medium text-kid-ink/80 [@media(max-height:700px)]:hidden [@media(orientation:portrait)_and_(max-height:760px)]:hidden">{intro}</p>
              <div className="flex flex-col items-center gap-4 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-end [@media(max-height:500px)]:gap-4">
                <fieldset className="flex flex-col items-center gap-2 [@media(max-height:500px)]:gap-1">
                  <legend className="mb-2 text-sm font-semibold text-kid-ink/65 [@media(max-height:500px)]:mb-1 [@media(max-height:500px)]:text-xs">{t("gonogo.speed")}</legend>
                  <div className="flex gap-3 [@media(max-height:500px)]:gap-2" role="group">
                    {(["normal", "slow"] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        data-testid={`gonogo-speed-${s}`}
                        aria-pressed={speed === s}
                        onClick={() => setSpeed(s)}
                        className={cn(
                          "min-h-16 min-w-36 rounded-full border-[3px] px-6 text-lg font-bold transition-colors [@media(max-height:500px)]:min-w-28 [@media(max-height:500px)]:px-4 [@media(max-height:500px)]:text-base",
                          speed === s ? "border-[#56708f] bg-[#56708f] text-[#fff8f0]" : "border-[#c9b39c] bg-[#fff6ea] text-kid-ink/80",
                        )}
                      >
                        {t(`gonogo.${s}`)}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <button
                  ref={startRef}
                  type="button"
                  data-testid="game-start"
                  onClick={start}
                  className="kid-btn kid-btn-primary mt-1 min-h-24 min-w-[min(72vw,300px)] px-12 text-[clamp(1.9rem,2vw+1.2rem,2.6rem)] [@media(max-height:500px)]:mt-0 [@media(max-height:500px)]:min-h-20 [@media(max-height:500px)]:min-w-0 [@media(max-height:500px)]:px-8 [@media(max-height:500px)]:text-[1.7rem]"
                >
                  {t("start")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {playing && (
        <button
          ref={fieldRef}
          type="button"
          data-testid="gonogo-field"
          aria-label={t("gonogo.field")}
          onPointerDown={(e) => {
            e.preventDefault();
            respond();
          }}
          onClick={(e) => {
            // Касание уже засчитано в onPointerDown; здесь — Enter и пробел с клавиатуры или кнопочного переключателя.
            if (e.detail === 0) respond();
          }}
          onKeyDown={(e) => {
            // Зажатый Enter (автоповтор) не отвечает за ребёнка на следующие показы — как и пробел (e.repeat).
            if (e.key === "Enter" && e.repeat) e.preventDefault();
          }}
          className="absolute inset-0 block size-full cursor-pointer touch-none outline-none"
        >
          {phase === "practice" && (
            <span className="absolute inset-x-0 top-[calc(max(env(safe-area-inset-top),12px)+14px)] text-center font-display text-xl font-bold text-kid-ink/60">
              {t("gonogo.practice")}
            </span>
          )}
          <span className="absolute inset-0 grid place-items-center">
            {stim?.kind === "sun" && (
              <span key={stim.n} className="kid-pop relative block size-[min(62vmin,400px)]" role="img" aria-label={t("gonogo.sun")}>
                <SunArt smiling={feedback === "hit"} className="size-full drop-shadow-[0_10px_24px_rgb(227_146_44/0.35)]" />
                {feedback === "hit" && <Sparkles />}
              </span>
            )}
            {stim?.kind === "cloud" && (
              <span
                key={stim.n}
                role="img"
                aria-label={t("gonogo.cloud")}
                className={cn("block w-[min(70vmin,440px)]", feedback === "drift" ? "kid-drift" : "kid-pop")}
              >
                <CloudArt className="w-full drop-shadow-[0_10px_20px_rgb(86_112_143/0.2)]" />
              </span>
            )}
          </span>
          {phase === "practice" && stim && (
            <span className="absolute inset-x-0 bottom-[12%] text-center font-display text-[clamp(1.5rem,2vw+1rem,2.4rem)] font-bold text-kid-ink/80">
              {stim.kind === "sun" ? practiceSun : practiceCloud}
            </span>
          )}
          {phase === "run" && (
            <span
              className="absolute inset-x-[12%] bottom-[max(env(safe-area-inset-bottom),20px)] h-3 overflow-hidden rounded-full bg-[#ecd9c4]"
              role="progressbar"
              aria-label={t("gonogo.progress", { n: shown, m: total })}
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={shown}
            >
              <span className="block h-full rounded-full bg-[#c9a27f] transition-[width] duration-500" style={{ width: `${(shown / Math.max(1, total)) * 100}%` }} />
            </span>
          )}
        </button>
      )}

      {phase === "practiceDone" && (
        <div className="kid-fade absolute inset-0 flex flex-col items-center justify-center gap-6 px-6 text-center">
          <SunArt smiling className="size-[min(40vmin,220px)]" />
          <p className="font-display text-[clamp(1.8rem,2vw+1.2rem,2.8rem)] font-bold text-balance">{practiceDone}</p>
          <button
            ref={playRef}
            type="button"
            data-testid="game-play"
            onClick={() => {
              sounds.tap();
              setPhase("run");
            }}
            className="kid-btn kid-btn-primary min-h-24 min-w-[min(72vw,300px)] px-12 text-[clamp(1.9rem,2vw+1.2rem,2.6rem)]"
          >
            {t("gonogo.play")}
          </button>
        </div>
      )}

      {(phase === "sending" || phase === "result") && (
        <GameResult coach={station.coach} stars={phase === "result" ? stars : null} lang={lang} onNext={onNext} />
      )}
    </div>
  );
}
