import "server-only";
import { getTranslations } from "next-intl/server";
import { relationKey } from "@/components/parent/relation";
import { GUARDIAN_RELATIONS } from "@/lib/consent";

/** Подпись «кем приходится ребёнку»: значение хранится по-русски («мать»), показывается на языке интерфейса. */
export type RelationLabels = Record<string, string>;

/**
 * Подписи значений GUARDIAN_RELATIONS на языке запроса (parent.common.relations): для полей согласия в кабинете
 * (клиентским формам передаются готовыми строками) и для показа сохранённого согласия. ru — те же слова, что в БД.
 */
export async function getRelationLabels(): Promise<RelationLabels> {
  const t = await getTranslations("parent.common.relations");
  return Object.fromEntries(GUARDIAN_RELATIONS.map((r) => [r, t(relationKey(r))]));
}

/** Сохранённое значение → подпись; незнакомое значение показывается как есть. */
export function relationLabel(labels: RelationLabels, relation: string): string {
  return labels[relation] ?? relation;
}
