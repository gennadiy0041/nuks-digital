import { BookOpenText, Home, Settings, Users } from "lucide-react";

/** Разделы кабинета. Подписи — common.nav.<key> (next-intl). */
export const NAV_ITEMS = [
  { href: "/app", key: "dashboard", icon: Home, exact: true },
  { href: "/app/children", key: "children", icon: Users, exact: false },
  { href: "/app/journal", key: "journal", icon: BookOpenText, exact: false },
  { href: "/app/settings", key: "settings", icon: Settings, exact: false },
] as const;

export function isActive(pathname: string, href: string, exact: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
