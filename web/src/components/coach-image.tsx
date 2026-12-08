import Image from "next/image";
import type { CoachKey } from "@nuks/engine";
import { COACHES } from "@/lib/coaches";
import { cn } from "@/lib/utils";

/**
 * Зверушка-тренер. `breathe` — мягкое «дыхание» (4 с, отключается при prefers-reduced-motion).
 * Пока 3D не готово — временная вырезка из листа референсов.
 */
export function CoachImage({
  coach,
  variant = "still",
  breathe = false,
  priority = false,
  className,
  sizes = "(max-width: 768px) 60vw, 360px",
  alt,
}: {
  coach: CoachKey;
  variant?: "still" | "avatar";
  breathe?: boolean;
  priority?: boolean;
  className?: string;
  sizes?: string;
  alt?: string;
}) {
  const info = COACHES[coach];
  const src = variant === "avatar" ? info.avatar : info.still;
  const [w, h] = variant === "avatar" ? [256, 256] : [info.width, info.height];
  return (
    <Image
      src={src}
      width={w}
      height={h}
      alt={alt ?? info.name}
      priority={priority}
      sizes={sizes}
      draggable={false}
      className={cn("h-auto w-full select-none object-contain", breathe && "animate-coach-breathe", className)}
    />
  );
}
