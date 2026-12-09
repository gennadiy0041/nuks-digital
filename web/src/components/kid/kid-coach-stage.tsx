"use client";

import type { CoachKey } from "@nuks/engine";
import { useLocale } from "next-intl";
import { CoachImage } from "@/components/coach-image";
import { coachName } from "@/lib/coaches";
import type { KidMedia } from "@/lib/kid/types";
import { cn } from "@/lib/utils";

/**
 * Тренер на карточке цвета bg-kid-card (#FFF6EA) — тот же фон у будущих петель-видео из Blender,
 * поэтому видео встанет в карточку без шва. Пока видео нет — фигурка с мягким «дыханием».
 * `hop` — радостный прыжок (при prefers-reduced-motion — статичное тёплое свечение).
 */
export function KidCoachStage({
  coach,
  media,
  hop = 0,
  label,
  className,
  imageClassName,
  priority = false,
  children,
}: {
  coach: CoachKey;
  media?: KidMedia | null;
  hop?: number;
  label?: string;
  className?: string;
  imageClassName?: string;
  priority?: boolean;
  children?: React.ReactNode;
}) {
  const locale = useLocale();
  return (
    <figure
      className={cn("kid-card kid-card-stitch relative isolate flex items-end justify-center overflow-hidden", className)}
      aria-label={label ?? coachName(coach, locale)}
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-[12%] bottom-[6%] h-[38%] rounded-[50%] bg-[radial-gradient(closest-side,#f6d9bc,transparent)] transition-opacity",
          hop > 0 ? "opacity-100" : "opacity-60",
        )}
      />
      {media ? (
        <video
          className="relative z-[1] h-full w-full object-contain"
          autoPlay
          loop
          muted
          playsInline
          preload="none"
          poster={media.poster}
          aria-hidden
          disablePictureInPicture
        >
          {media.webm && <source src={media.webm} type="video/webm" />}
          {media.mp4 && <source src={media.mp4} type="video/mp4" />}
        </video>
      ) : (
        <div key={hop} className={cn("relative z-[1] flex h-full w-full items-end justify-center", hop > 0 && "animate-coach-hop")}>
          <CoachImage
            coach={coach}
            breathe
            priority={priority}
            alt=""
            sizes="(orientation: landscape) 40vw, 80vw"
            className={cn("h-full w-full object-contain object-bottom", imageClassName)}
          />
        </div>
      )}
      {children}
    </figure>
  );
}
