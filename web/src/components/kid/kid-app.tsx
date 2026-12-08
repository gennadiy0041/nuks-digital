"use client";

import type { CoachKey } from "@nuks/engine";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { createWakeLock, enterFullscreen, exitFullscreen } from "@/lib/kid/device";
import { CHEER_MS } from "@/lib/kid/rules";
import { isSoundEnabled, setQuietMode, setSoundScope, sounds, unlockAudio } from "@/lib/kid/sounds";
import type { GoNoGoTrialInput, KidState } from "@/lib/kid/types";
import { useKidConnection } from "@/lib/kid/use-kid-state";
import { voice } from "@/lib/voice";
import { FirefliesGame } from "./games/fireflies";
import { GoNoGoGame } from "./games/go-no-go";
import { KidControls } from "./kid-controls";
import { KidExitPad } from "./kid-exit-pad";
import { KidBackTrap } from "./kid-guards";
import { KidMap } from "./kid-map";
import { KidStationView } from "./kid-station";
import { KidCheer, KidClosed, KidFinish, KidStart } from "./kid-views";

type Mode = "map" | "station" | "game";

interface Cheer {
  coach: CoachKey;
  text: string;
  voiceKey: string;
}

/**
 * Детский экран занятия: старт → карта маршрута → станции и мини-игры → финиш.
 * Экран следует за специалистом (опрос состояния), без навигации и ссылок. «Готово!» и итоги игр не теряются
 * при обрыве связи (очередь в use-kid-state.ts). Выход — долгое нажатие на замок и код взрослого.
 */
export function KidApp({
  token,
  initialState,
  returnTo,
}: {
  token: string;
  initialState: KidState | null;
  returnTo: string | null;
}) {
  const t = useTranslations("kid");
  const router = useRouter();
  // Открыто специалистом на своём устройстве (есть путь возврата) — это не подключение планшета.
  const { state, gone, send, offline } = useKidConnection(token, initialState, { hello: returnTo === null });
  const [started, setStarted] = useState(false);
  const [mode, setMode] = useState<Mode>("map");
  const [gamePos, setGamePos] = useState<number | null>(null);
  const [gameStarted, setGameStarted] = useState(false);
  const [cheer, setCheer] = useState<Cheer | null>(null);
  const [exitOpen, setExitOpen] = useState(false);
  const wake = useRef<ReturnType<typeof createWakeLock> | null>(null);
  const cheerTimer = useRef<number | null>(null);
  const lockRef = useRef<HTMLButtonElement>(null);

  const lang = state?.lang ?? "ru";
  const quiet = state?.quiet ?? false;

  useEffect(() => {
    setQuietMode(quiet);
  }, [quiet]);

  // Выключенный звук относится только к экрану этого занятия: другой ребёнок на том же планшете начинает со звуком.
  useEffect(() => {
    setSoundScope(token);
    voice.setEnabled(isSoundEnabled());
  }, [token]);

  useEffect(() => {
    voice.preload(lang);
  }, [lang]);

  useEffect(
    () => () => {
      if (cheerTimer.current !== null) window.clearTimeout(cheerTimer.current);
      wake.current?.release();
      voice.cancel();
    },
    [],
  );

  const stations = state?.stations ?? [];
  const current = stations.find((s) => s.position === state?.current) ?? null;
  // Ребёнок на экране станции, а специалист переключил на игру — открываем игру.
  const followGame = mode === "station" && !!current?.game;
  const gameStation = followGame
    ? current
    : gamePos === null
      ? null
      : (stations.find((s) => s.position === gamePos) ?? null);
  const finished = !!state && (state.lessonStatus === "completed" || state.allDone);
  // Игра идёт, пока ребёнок её не закончил; если игра ещё не начата, а специалист переключил станцию — следуем за ним.
  const inGame =
    (mode === "game" || followGame) && !!gameStation?.game && (gameStarted || gameStation.position === state?.current);

  type View = "closed" | "start" | "cheer" | "game" | "finish" | "station" | "map";
  const view: View =
    gone || !state
      ? "closed"
      : !started
        ? "start"
        : cheer
          ? "cheer"
          : inGame
            ? "game"
            : finished
              ? "finish"
              : mode === "station" && current
                ? "station"
                : "map";

  const handleStart = () => {
    // Всё, что требует жеста пользователя, — синхронно в обработчике касания.
    unlockAudio();
    voice.unlock();
    enterFullscreen();
    wake.current ??= createWakeLock();
    wake.current.request();
    sounds.tap();
    setStarted(true);
    setMode("map");
    if (!finished) void voice.speak(t("voice.start"), { lang, key: "kid.start" });
  };

  const openStation = () => {
    if (!current) return;
    sounds.tap();
    voice.cancel();
    void send({ type: "go", position: current.position, exerciseId: current.exerciseId });
    if (current.game) {
      setGamePos(current.position);
      setGameStarted(false);
      setMode("game");
    } else {
      setMode("station");
    }
  };

  const markDone = () => {
    if (!current || cheer) return;
    const variant = current.position % 3;
    sounds.chime();
    setCheer({ coach: current.coach, text: t(`cheer.${variant}`), voiceKey: `kid.cheer.${variant}` });
    void send({ type: "done", position: current.position, exerciseId: current.exerciseId });
    if (cheerTimer.current !== null) window.clearTimeout(cheerTimer.current);
    cheerTimer.current = window.setTimeout(() => {
      cheerTimer.current = null;
      setCheer(null);
      setMode("map");
    }, CHEER_MS);
  };

  const gamePosition = gameStation?.position ?? null;
  const gameExercise = gameStation?.exerciseId;

  // Игры сами защищены от повторной отправки (ref), поэтому мемоизация здесь не нужна.
  const finishGoNoGo = async (trials: GoNoGoTrialInput[]) => {
    if (gamePosition === null) return null;
    const r = await send({ type: "game", position: gamePosition, exerciseId: gameExercise, trials });
    return r.ok ? (r.stars ?? null) : null;
  };

  const finishFireflies = async (maxChain: number, attempts: number) => {
    if (gamePosition === null) return null;
    const r = await send({ type: "game", position: gamePosition, exerciseId: gameExercise, maxChain, attempts });
    return r.ok ? (r.stars ?? null) : null;
  };

  const onGameStarted = useCallback(() => setGameStarted(true), []);

  const leaveGame = () => {
    if (gameStation) void send({ type: "done", position: gameStation.position, exerciseId: gameStation.exerciseId });
    sounds.tap();
    setGamePos(null);
    setGameStarted(false);
    setMode("map");
  };

  const closeExitPad = () => {
    setExitOpen(false);
    // Фокус — обратно на замок (а не на <body>): с клавиатуры можно сразу попробовать ещё раз.
    window.requestAnimationFrame(() => lockRef.current?.focus({ preventScroll: true }));
  };

  const exitKidMode = async () => {
    voice.cancel();
    wake.current?.release();
    await exitFullscreen();
    window.location.replace(returnTo ?? "/kid");
  };

  const index = current ? stations.indexOf(current) : -1;
  const showStationLabel = state && (view === "map" || view === "station") && index >= 0;
  const darkGame = view === "game" && gameStation?.game?.kind === "sequence";

  return (
    <main className="absolute inset-0">
      {view !== "closed" && <KidBackTrap />}

      {/* Пока открыт код взрослого, экран за ним недоступен ни касанию, ни Tab. */}
      <div className="absolute inset-0" inert={exitOpen}>
        {showStationLabel && (
          <p className="pointer-events-none absolute inset-x-20 top-[calc(max(env(safe-area-inset-top),12px)+10px)] z-30 text-center font-display text-[clamp(1.25rem,1.2vw+0.9rem,1.9rem)] font-bold text-kid-ink/85 [@media(max-height:500px)]:top-[calc(max(env(safe-area-inset-top),8px)+8px)] [@media(max-height:500px)]:text-[1.15rem]">
            {t("map.station", { n: index + 1, m: stations.length })}
          </p>
        )}

        {view === "closed" && <KidClosed onEnterCode={() => router.replace("/kid")} />}
        {view === "start" && state && <KidStart name={state.childName} coach={state.coach} onStart={handleStart} />}
        {view === "map" && state && <KidMap stations={stations} current={state.current} coach={state.coach} onGo={openStation} />}
        {view === "station" && current && (
          <KidStationView key={current.position} station={current} lang={lang} onDone={markDone} busy={!!cheer} />
        )}
        {view === "cheer" && cheer && <KidCheer coach={cheer.coach} text={cheer.text} voiceKey={cheer.voiceKey} lang={lang} />}
        {view === "game" && gameStation?.game?.kind === "gonogo" && (
          <GoNoGoGame
            key={gameStation.position}
            station={gameStation}
            game={gameStation.game}
            lang={lang}
            onStarted={onGameStarted}
            onFinish={finishGoNoGo}
            onNext={leaveGame}
          />
        )}
        {view === "game" && gameStation?.game?.kind === "sequence" && (
          <FirefliesGame
            key={gameStation.position}
            station={gameStation}
            game={gameStation.game}
            lang={lang}
            onStarted={onGameStarted}
            onFinish={finishFireflies}
            onNext={leaveGame}
          />
        )}
        {view === "finish" && state && <KidFinish coach={state.coach} stars={state.stars} reward={state.reward} lang={lang} />}

        {view !== "closed" && (
          <KidControls dark={darkGame} offline={offline} lockRef={lockRef} onUnlock={() => setExitOpen(true)} />
        )}
      </div>
      {exitOpen && <KidExitPad token={token} onCancel={closeExitPad} onExit={() => void exitKidMode()} />}
    </main>
  );
}
