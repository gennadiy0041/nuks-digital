import { BookOpenText, Home, Settings, Users } from "lucide-react";

export const NAV_ITEMS = [
  { href: "/app", label: "Главная", icon: Home, exact: true },
  { href: "/app/children", label: "Дети", icon: Users, exact: false },
  { href: "/app/journal", label: "Журнал", icon: BookOpenText, exact: false },
  { href: "/app/settings", label: "Настройки", icon: Settings, exact: false },
] as const;

export function isActive(pathname: string, href: string, exact: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
