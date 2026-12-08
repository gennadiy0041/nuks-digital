/**
 * Куда вернуть после входа. Разрешаем только пути кабинета (/app, /app/…, /app?…) —
 * никаких внешних адресов, «//host», обратных слэшей и управляющих символов (open redirect).
 */
export function safeNextPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 512) return null;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return null;
  if (value !== "/app" && !value.startsWith("/app/") && !value.startsWith("/app?") && !value.startsWith("/app#")) return null;
  if (value.includes("//")) return null;
  return value;
}
