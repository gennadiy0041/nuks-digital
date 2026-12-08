/** Безопасный путь возврата из детского режима: только страницы кабинета (/app/…), без внешних адресов. */
export function safeReturnPath(value: string | string[] | null | undefined): string | null {
  const v = Array.isArray(value) ? value[0] : value;
  if (!v) return null;
  if (!/^\/app\/[A-Za-z0-9/_-]*$/.test(v)) return null;
  if (v.includes("//")) return null;
  return v;
}
