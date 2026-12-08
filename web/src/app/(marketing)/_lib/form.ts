/** Общие типы и помощники форм публичной части (вход, регистрация, заявка на пилот). */

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

/**
 * Состояние формы для useActionState: { ok: true, … } | { ok: false, error }.
 * `values` возвращаются при ошибке, чтобы поля не очищались (кроме пароля).
 */
export type FormState<K extends string, Extra extends object = object> =
  | { ok?: undefined }
  | ({ ok: true } & Extra)
  | { ok: false; error?: string; code?: string; fieldErrors?: FieldErrors<K>; values?: Partial<Record<K, string>> };

/** Строковое поле из FormData: обрезано, пустое → undefined. */
export function field(form: FormData, name: string): string | undefined {
  const v = form.get(name);
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  return s.length > 0 ? s : undefined;
}

/** Сырой пароль: без обрезки пробелов (пробелы — часть пароля). */
export function rawField(form: FormData, name: string): string {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
}
