import { getExercise, type CoachKey } from "@nuks/engine";

export interface CoachInfo {
  key: CoachKey;
  name: string;
  /** Роль в продукте (docs/CHARACTERS.md §2; предложение, утвердить со специалистами). */
  role: string;
  still: string;
  avatar: string;
  /** Размер still.webp — для next/image без сдвига макета. */
  width: number;
  height: number;
  /** Акцент карточки тренера. */
  accent: string;
  /** Фон карточки тренера (светлый тон того же цвета). */
  soft: string;
}

/**
 * Временные изображения — вырезки из листа референсов (assets/references/characters_sheet.png).
 * В фазе 2 их заменят рендеры Blender (web/public/coaches/<key>/…, манифест coaches.json).
 */
export const COACHES: Record<CoachKey, CoachInfo> = {
  bear: { key: "bear", name: "Медвежонок", role: "главный проводник по маршруту; равновесие, марш, мяч", still: "/coaches/bear/still.webp", avatar: "/coaches/bear/avatar.webp", width: 574, height: 768, accent: "#56708f", soft: "#e6edf4" },
  monkey: { key: "monkey", name: "Обезьянка", role: "упражнения для рук и пальцев", still: "/coaches/monkey/still.webp", avatar: "/coaches/monkey/avatar.webp", width: 576, height: 768, accent: "#3f6b55", soft: "#e4efe8" },
  rabbit: { key: "rabbit", name: "Зайчик", role: "прыжки, «Замри — отомри»", still: "/coaches/rabbit/still.webp", avatar: "/coaches/rabbit/avatar.webp", width: 488, height: 768, accent: "#b8841c", soft: "#fbf0d9" },
  fox: { key: "fox", name: "Лиса", role: "точные шаги, задания на правила и смекалку", still: "/coaches/fox/still.webp", avatar: "/coaches/fox/avatar.webp", width: 537, height: 768, accent: "#b8532a", soft: "#fbe6db" },
  turtle: { key: "turtle", name: "Черепаха", role: "медленные спокойные упражнения: ползание, дыхание", still: "/coaches/turtle/still.webp", avatar: "/coaches/turtle/avatar.webp", width: 768, height: 585, accent: "#6e7a33", soft: "#eef0dd" },
  hedgehog: { key: "hedgehog", name: "Ёжик", role: "перекаты, мелкая моторика", still: "/coaches/hedgehog/still.webp", avatar: "/coaches/hedgehog/avatar.webp", width: 647, height: 768, accent: "#a8533a", soft: "#f6e2da" },
  owl: { key: "owl", name: "Сова", role: "внимание и память", still: "/coaches/owl/still.webp", avatar: "/coaches/owl/avatar.webp", width: 541, height: 768, accent: "#9a5b2a", soft: "#f6e8da" },
  firefly: { key: "firefly", name: "Светлячок", role: "игра «Светлячки», подсказки и награды", still: "/coaches/firefly/still.webp", avatar: "/coaches/firefly/avatar.webp", width: 768, height: 695, accent: "#2f7f76", soft: "#e0f0ee" },
};

export const COACH_KEYS = Object.keys(COACHES) as CoachKey[];

export function isCoachKey(value: string | null | undefined): value is CoachKey {
  return !!value && value in COACHES;
}

/** Тренер упражнения из каталога; по умолчанию — медвежонок-проводник. */
export function coachForExercise(exerciseId: string): CoachInfo {
  const key = getExercise(exerciseId)?.coach;
  return COACHES[key ?? "bear"];
}
