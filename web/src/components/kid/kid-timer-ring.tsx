"use client";

import { useEffect, useState } from "react";
import type { KidSlot } from "@/lib/kid/types";
import { SlotIcon } from "./kid-icons";

const R = 30;
const C = 2 * Math.PI * R;

/**
 * Спокойный таймер упражнения: кольцо медленно заполняется за время упражнения.
 * Без цифр, без мигания и без сигнала в конце — просто полное кольцо.
 */
export function KidTimerRing({ durationMin, slot, label }: { durationMin: number; slot: KidSlot; label: string }) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const total = Math.max(1, durationMin) * 60_000;
    const started = performance.now();
    const id = window.setInterval(() => {
      const p = Math.min(1, (performance.now() - started) / total);
      setProgress(p);
      if (p >= 1) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [durationMin]);

  return (
    <div role="img" aria-label={label} className="relative grid size-[76px] place-items-center rounded-full bg-[#fff6ea] shadow-[0_6px_16px_rgb(120_70_40/0.16)]">
      <svg viewBox="0 0 76 76" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx="38" cy="38" r={R} fill="none" stroke="#f1dfca" strokeWidth="7" />
        <circle
          className="kid-ring-progress"
          cx="38"
          cy="38"
          r={R}
          fill="none"
          stroke="#7d8a3d"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - progress)}
        />
      </svg>
      <SlotIcon slot={slot} size={34} className="relative text-[#7a5236]" />
    </div>
  );
}
