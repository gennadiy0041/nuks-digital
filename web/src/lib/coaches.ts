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
 * Статичные изображения (аватары в кабинете, лендинг, карта и старт детского режима) — иллюстрации из листа
 * референсов (assets/references/characters_sheet.png): ref-still.webp, ref-avatar.webp.
 * Движение — рендеры Blender (фаза 2): петли idle/happy и анимации упражнений «как в зеркале» из манифеста
 * web/public/coaches/coaches.json, их показывает экран станции (lib/kid/media.ts).
 * Статичные рендеры Blender тоже лежат рядом (still.png 1024, still.webp, avatar.webp): чтобы перейти на них,
 * замените пути ниже и размеры на 1024×1024.
 */
export const COACHES: Record<CoachKey, CoachInfo> = {
  bear: { key: "bear", name: "Медвежонок", role: "главный проводник по маршруту; равновесие, марш, мяч", still: "/coaches/bear/ref-still.webp", avatar: "/coaches/bear/ref-avatar.webp", width: 574, height: 768, accent: "#56708f", soft: "#e6edf4" },
  monkey: { key: "monkey", name: "Обезьянка", role: "упражнения для рук и пальцев", still: "/coaches/monkey/ref-still.webp", avatar: "/coaches/monkey/ref-avatar.webp", width: 576, height: 768, accent: "#3f6b55", soft: "#e4efe8" },
  rabbit: { key: "rabbit", name: "Зайчик", role: "прыжки, «Замри — отомри»", still: "/coaches/rabbit/ref-still.webp", avatar: "/coaches/rabbit/ref-avatar.webp", width: 488, height: 768, accent: "#b8841c", soft: "#fbf0d9" },
  fox: { key: "fox", name: "Лиса", role: "точные шаги, задания на правила и смекалку", still: "/coaches/fox/ref-still.webp", avatar: "/coaches/fox/ref-avatar.webp", width: 537, height: 768, accent: "#b8532a", soft: "#fbe6db" },
  turtle: { key: "turtle", name: "Черепаха", role: "медленные спокойные упражнения: ползание, дыхание", still: "/coaches/turtle/ref-still.webp", avatar: "/coaches/turtle/ref-avatar.webp", width: 768, height: 585, accent: "#6e7a33", soft: "#eef0dd" },
  hedgehog: { key: "hedgehog", name: "Ёжик", role: "перекаты, мелкая моторика", still: "/coaches/hedgehog/ref-still.webp", avatar: "/coaches/hedgehog/ref-avatar.webp", width: 647, height: 768, accent: "#a8533a", soft: "#f6e2da" },
  owl: { key: "owl", name: "Сова", role: "внимание и память", still: "/coaches/owl/ref-still.webp", avatar: "/coaches/owl/ref-avatar.webp", width: 541, height: 768, accent: "#9a5b2a", soft: "#f6e8da" },
  firefly: { key: "firefly", name: "Светлячок", role: "игра «Светлячки», подсказки и награды", still: "/coaches/firefly/ref-still.webp", avatar: "/coaches/firefly/ref-avatar.webp", width: 768, height: 695, accent: "#2f7f76", soft: "#e0f0ee" },
};

/** Имена зверушек на kk и en (черновик перевода, имена утверждаются вместе с командой). */
const COACH_NAMES_I18N: Record<"kk" | "en", Record<CoachKey, string>> = {
  kk: { bear: "Қонжық", monkey: "Маймыл", rabbit: "Қоян", fox: "Түлкі", turtle: "Тасбақа", hedgehog: "Кірпі", owl: "Үкі", firefly: "Жарқырауық" },
  en: { bear: "Bear cub", monkey: "Monkey", rabbit: "Bunny", fox: "Fox", turtle: "Turtle", hedgehog: "Hedgehog", owl: "Owl", firefly: "Firefly" },
};

/** Имя зверушки на языке интерфейса (ru — COACHES[key].name). */
export function coachName(key: CoachKey, locale: string = "ru"): string {
  return locale === "kk" || locale === "en" ? COACH_NAMES_I18N[locale][key] : COACHES[key].name;
}

export const COACH_KEYS = Object.keys(COACHES) as CoachKey[];

export function isCoachKey(value: string | null | undefined): value is CoachKey {
  return !!value && value in COACHES;
}

/** Тренер упражнения из каталога; по умолчанию — медвежонок-проводник. */
export function coachForExercise(exerciseId: string): CoachInfo {
  const key = getExercise(exerciseId)?.coach;
  return COACHES[key ?? "bear"];
}
