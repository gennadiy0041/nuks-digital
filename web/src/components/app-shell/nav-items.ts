import { BookOpenText, Building2, Home, Settings, Users } from "lucide-react";

/** Разделы кабинета. Подписи — common.nav.<key> (next-intl). headOnly — только руководителю центра. */
export const NAV_ITEMS = [
  { href: "/app", key: "dashboard", icon: Home, exact: true, headOnly: false },
  { href: "/app/children", key: "children", icon: Users, exact: false, headOnly: false },
  { href: "/app/team", key: "team", icon: Building2, exact: false, headOnly: true },
  { href: "/app/journal", key: "journal", icon: BookOpenText, exact: false, headOnly: false },
  { href: "/app/settings", key: "settings", icon: Settings, exact: false, headOnly: false },
] as const;

export function navItemsFor(isHead: boolean) {
  return NAV_ITEMS.filter((i) => isHead || !i.headOnly);
}

export function isActive(pathname: string, href: string, exact: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
