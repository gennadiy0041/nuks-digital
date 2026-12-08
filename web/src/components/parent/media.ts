import type { CoachKey } from "@nuks/engine";
import manifestJson from "../../../public/coaches/coaches.json";
import { coachMedia } from "@/lib/kid/media";
import type { KidMedia } from "@/lib/kid/types";

/**
 * Видео упражнения для задания домой: петля Blender из манифеста (то же, что на экране станции в детском режиме).
 * coachMedia без анимации упражнения отдаёт петлю «ожидание» — родителю она ничего не показывает, поэтому
 * в этом случае возвращается null и карточка показывает статичную фигурку.
 */
export interface ExerciseVideo extends KidMedia {
  /** Анимация «как в зеркале»: зверушка поднимает левую лапу, когда ребёнку нужно поднять правую руку. */
  mirrored: boolean;
}

function mirroredFlag(coach: CoachKey, exerciseId: string): boolean {
  const coaches = (manifestJson as { coaches?: Record<string, { animations?: Record<string, { mirrored?: unknown }> }> })
    .coaches;
  return coaches?.[coach]?.animations?.[exerciseId]?.mirrored === true;
}

export function exerciseVideo(coach: CoachKey, exerciseId: string): ExerciseVideo | null {
  const media = coachMedia(coach, exerciseId);
  if (!media) return null;
  const idle = coachMedia(coach, "idle");
  const isIdleFallback = !!idle && (media.mp4 ?? media.webm) === (idle.mp4 ?? idle.webm);
  if (isIdleFallback) return null;
  return { ...media, mirrored: mirroredFlag(coach, exerciseId) };
}
