/**
 * Куда вернуть после входа. Разрешаем только свои разделы: кабинет (/app…), кабинет родителя (/parent…), админка (/admin…) —
 * никаких внешних адресов, «//host», обратных слэшей и управляющих символов (open redirect).
 */
export function safeNextPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 512) return null;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return null;
  const allowed = ["/app", "/parent", "/admin"].some(
    (root) => value === root || value.startsWith(`${root}/`) || value.startsWith(`${root}?`) || value.startsWith(`${root}#`),
  );
  if (!allowed) return null;
  if (value.includes("//")) return null;
  return value;
}
