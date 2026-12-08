"use client";

import { Lock, Volume2, VolumeX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { setSoundEnabled } from "@/lib/kid/sounds";
import { EXIT_HOLD_MS } from "@/lib/kid/rules";
import { useSoundOn } from "@/lib/kid/use-kid-state";
import { voice } from "@/lib/voice";
import { cn } from "@/lib/utils";

const RING = 2 * Math.PI * 24;

/**
 * Углы экрана: слева — неприметный замок для взрослого (долгое нажатие 2 с с видимым кольцом),
 * справа — звук вкл/выкл. Обе кнопки 56 px.
 */
export function KidControls({ onUnlock, dark = false }: { onUnlock: () => void; dark?: boolean }) {
  const t = useTranslations("kid.controls");
  const soundOn = useSoundOn();
  const [progress, setProgress] = useState(0);
  const raf = useRef<number | null>(null);
  const startedAt = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    startedAt.current = null;
    setProgress(0);
  }, []);

  const start = useCallback(() => {
    if (raf.current !== null) return;
    startedAt.current = performance.now();
    const loop = (now: number) => {
      const began = startedAt.current;
      if (began === null) return;
      const p = Math.min(1, (now - began) / EXIT_HOLD_MS);
      setProgress(p);
      if (p >= 1) {
        raf.current = null;
        startedAt.current = null;
        setProgress(0);
        onUnlock();
        return;
      }
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
  }, [onUnlock]);

  useEffect(() => () => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    voice.setEnabled(next);
  };

  const holding = progress > 0;

  return (
    <>
      <button
        type="button"
        data-testid="kid-lock"
        aria-label={t("lock")}
        title={t("lock")}
        className={cn(
          "absolute top-[max(env(safe-area-inset-top),12px)] left-[max(env(safe-area-inset-left),12px)] z-40 grid size-14 place-items-center rounded-full transition-opacity [@media(max-height:500px)]:top-[max(env(safe-area-inset-top),6px)] [@media(max-height:500px)]:size-12",
          dark ? "text-[#fff6ea]" : "text-kid-ink",
          holding ? "bg-kid-card/90 opacity-100" : "opacity-30",
        )}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture?.(e.pointerId);
          start();
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          stop();
        }}
        onPointerCancel={stop}
        onPointerLeave={stop}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
            e.preventDefault();
            start();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === "Enter" || e.key === " ") stop();
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <svg viewBox="0 0 56 56" className="absolute inset-0 size-full -rotate-90" aria-hidden>
          <circle
            cx="28"
            cy="28"
            r="24"
            fill="none"
            stroke="#56708f"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={RING}
            strokeDashoffset={RING * (1 - progress)}
            opacity={holding ? 1 : 0}
          />
        </svg>
        <Lock className="size-6" aria-hidden />
      </button>

      <button
        type="button"
        data-testid="kid-sound"
        aria-label={soundOn ? t("soundOff") : t("soundOn")}
        aria-pressed={soundOn}
        className={cn(
          "absolute top-[max(env(safe-area-inset-top),12px)] right-[max(env(safe-area-inset-right),12px)] z-40 grid size-14 place-items-center rounded-full shadow-[0_4px_0_rgb(120_70_40/0.15)] [@media(max-height:500px)]:top-[max(env(safe-area-inset-top),6px)] [@media(max-height:500px)]:size-12",
          dark ? "bg-[#fff6ea]/90 text-[#1d3f3c]" : "bg-kid-card text-[#3f5875]",
        )}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          toggleSound();
        }}
      >
        {soundOn ? <Volume2 className="size-7" aria-hidden /> : <VolumeX className="size-7" aria-hidden />}
      </button>
    </>
  );
}
