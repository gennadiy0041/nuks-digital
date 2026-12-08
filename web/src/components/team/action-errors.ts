import "server-only";
import { TariffError } from "@/lib/dal/tariff";
import { TeamError } from "@/lib/dal/team";
import { getTeamT } from "./intl";

export type TeamActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

/** Ожидаемые ошибки DAL раздела руководителя → понятное сообщение (team.errors.*); остальное — в error.tsx. */
export async function teamErrorMessage(e: unknown): Promise<{ ok: false; error: string }> {
  const t = await getTeamT("errors");
  if (e instanceof TeamError) return { ok: false, error: t(e.code, { count: e.count ?? 0 }) };
  if (e instanceof TariffError) return { ok: false, error: t(e.code) };
  throw e;
}

export async function validationError(): Promise<{ ok: false; error: string }> {
  return { ok: false, error: (await getTeamT("errors"))("validation") };
}
