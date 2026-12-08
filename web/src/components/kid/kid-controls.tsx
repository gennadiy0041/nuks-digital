"use client";

import { Lock, Volume2, VolumeX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type Ref } from "react";
import { setSoundEnabled } from "@/lib/kid/sounds";
import { EXIT_HOLD_MS } from "@/lib/kid/rules";
import { useSoundOn } from "@/lib/kid/use-kid-state";
import { voice } from "@/lib/voice";
import { cn } from "@/lib/utils";

const RING = 2 * Math.PI * 24;

/**
 * Углы экрана: слева — неприметный замок для взрослого (долгое нажатие 2 с с видимым кольцом),
 * справа — звук вкл/выкл. Зона касания у обеих кнопок 64 px на любом экране (правило детского режима);
 * замок неприметен за счёт прозрачности, а не размера. Без связи на замке спокойная точка (подсказка взрослому).
 */
export function KidControls({
  onUnlock,
  dark = false,
  offline = false,
  lockRef,
}: {
  onUnlock: () => void;
  dark?: boolean;
  offline?: boolean;
  lockRef?: Ref<HTMLButtonElement>;
}) {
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
  const corner = "absolute z-40 grid size-16 place-items-center rounded-full";

  return (
    <>
      <button
        ref={lockRef}
        type="button"
        data-testid="kid-lock"
        aria-label={offline ? `${t("lock")}. ${t("offline")}` : t("lock")}
        title={t("lock")}
        className={cn(
          corner,
          "top-[max(env(safe-area-inset-top),8px)] left-[max(env(safe-area-inset-left),8px)] transition-opacity [@media(max-height:500px)]:top-[max(env(safe-area-inset-top),2px)]",
          dark ? "text-[#fff6ea]" : "text-kid-ink",
          holding ? "opacity-100" : "opacity-30",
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
        <span
          aria-hidden
          className={cn("absolute inset-1 rounded-full transition-colors", holding ? "bg-kid-card/90" : "bg-transparent")}
        />
        <svg viewBox="0 0 56 56" className="absolute inset-1 size-14 -rotate-90" aria-hidden>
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
        <Lock className="relative size-6" aria-hidden />
        {offline && (
          <span
            aria-hidden
            data-testid="kid-offline"
            className="absolute top-2.5 right-2.5 size-3 rounded-full border-2 border-[#fff6ea] bg-[#c98a2e]"
          />
        )}
      </button>

      <button
        type="button"
        data-testid="kid-sound"
        aria-label={t("sound")}
        aria-pressed={soundOn}
        className={cn(
          corner,
          "top-[max(env(safe-area-inset-top),8px)] right-[max(env(safe-area-inset-right),8px)] [@media(max-height:500px)]:top-[max(env(safe-area-inset-top),2px)]",
        )}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          toggleSound();
        }}
      >
        {/* Видимый круг 56 px (48 px на низком экране) внутри зоны касания 64 px. */}
        <span
          aria-hidden
          className={cn(
            "grid size-14 place-items-center rounded-full shadow-[0_4px_0_rgb(120_70_40/0.15)] [@media(max-height:500px)]:size-12",
            dark ? "bg-[#fff6ea]/90 text-[#1d3f3c]" : "bg-kid-card text-[#3f5875]",
          )}
        >
          {soundOn ? <Volume2 className="size-7" aria-hidden /> : <VolumeX className="size-7" aria-hidden />}
        </span>
      </button>
    </>
  );
}
