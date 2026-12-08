import type { CoachKey } from "@nuks/engine";
import { z } from "zod";
import manifestJson from "../../../public/coaches/coaches.json";
import type { KidMedia } from "./types";

/**
 * Петли-видео тренеров из манифеста web/public/coaches/coaches.json (рендеры Blender, фаза 2).
 * Ожидаемый формат записи анимации: { "mp4": "/coaches/bear/NX-MOT-01.mp4", "webm": "…", "poster": "…jpg" }
 * под ключом упражнения (например, "NX-MOT-01") или "idle". Пока анимаций нет — детский экран показывает фигурку.
 */
const animationSchema = z.looseObject({
  mp4: z.string().optional(),
  webm: z.string().optional(),
  poster: z.string().optional(),
});

const manifestSchema = z.object({
  coaches: z.record(
    z.string(),
    z.looseObject({ animations: z.record(z.string(), z.unknown()).optional() }),
  ),
});

const parsed = manifestSchema.safeParse(manifestJson);

/** Только локальные пути (без внешних адресов): /coaches/… */
function localPath(value: string | undefined): string | undefined {
  return value && /^\/coaches\/[\w./-]+$/.test(value) && !value.includes("..") ? value : undefined;
}

export function coachMedia(coach: CoachKey, exerciseId: string): KidMedia | null {
  if (!parsed.success) return null;
  const animations = parsed.data.coaches[coach]?.animations;
  if (!animations) return null;
  const entry = animationSchema.safeParse(animations[exerciseId] ?? animations.idle);
  if (!entry.success) return null;
  const media: KidMedia = {
    mp4: localPath(entry.data.mp4),
    webm: localPath(entry.data.webm),
    poster: localPath(entry.data.poster),
  };
  return media.mp4 || media.webm ? media : null;
}
