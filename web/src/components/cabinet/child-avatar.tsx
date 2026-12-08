import type { CoachKey } from "@nuks/engine";
import { CoachImage } from "@/components/coach-image";
import { COACHES, isCoachKey } from "@/lib/coaches";
import { cn } from "@/lib/utils";

/**
 * Аватар ребёнка в кабинете — его любимый тренер (child.coach) в круге мягкого цвета тренера.
 * Декоративный: имя ребёнка всегда написано рядом, поэтому alt пустой.
 */
export function ChildAvatar({
  coach,
  size = 48,
  className,
  dimmed = false,
}: {
  coach: string;
  size?: number;
  className?: string;
  dimmed?: boolean;
}) {
  const key: CoachKey = isCoachKey(coach) ? coach : "bear";
  const info = COACHES[key];
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-flex shrink-0 items-end justify-center overflow-hidden rounded-full ring-1 ring-black/5",
        dimmed && "opacity-60 grayscale-[35%]",
        className,
      )}
      style={{ width: size, height: size, backgroundColor: info.soft }}
    >
      <CoachImage
        coach={key}
        variant="avatar"
        sizes={`${size * 2}px`}
        alt=""
        className="h-[118%] w-[118%] max-w-none translate-y-[9%] object-cover object-top"
      />
    </span>
  );
}
