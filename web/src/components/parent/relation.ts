import { GUARDIAN_RELATIONS } from "@/lib/consent";

export type GuardianRelation = (typeof GUARDIAN_RELATIONS)[number];

/** Ключи переводов для значений GUARDIAN_RELATIONS (в БД хранится русское слово: «мать», «отец», …). */
const KEYS: Record<GuardianRelation, "mother" | "father" | "guardian"> = {
  мать: "mother",
  отец: "father",
  "законный представитель": "guardian",
};

export function relationKey(relation: string): "mother" | "father" | "guardian" {
  return KEYS[relation as GuardianRelation] ?? "guardian";
}

export function isGuardianRelation(value: string): value is GuardianRelation {
  return (GUARDIAN_RELATIONS as readonly string[]).includes(value);
}
