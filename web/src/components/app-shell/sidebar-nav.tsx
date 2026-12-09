"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { isActive, navItemsFor } from "./nav-items";

/** Боковая навигация кабинета (ноутбук, планшет в альбомной ориентации). */
export function SidebarNav({ isHead = false }: { isHead?: boolean }) {
  const pathname = usePathname();
  const t = useTranslations("common.nav");
  return (
    <nav aria-label={t("sections")} className="flex flex-col gap-1">
      {navItemsFor(isHead).map(({ href, key, icon: Icon, exact }) => {
        const active = isActive(pathname, href, exact);
        return (
          <Link
            key={href}
            href={href}
            data-tour={`nav-${href.split("/").pop()}`}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors",
              active ? "bg-primary text-primary-foreground" : "text-foreground/80 hover:bg-secondary",
            )}
          >
            <Icon className="size-5 shrink-0" aria-hidden />
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}

/** Нижняя панель на телефоне и планшете в портретной ориентации. */
export function MobileNav({ isHead = false }: { isHead?: boolean }) {
  const pathname = usePathname();
  const t = useTranslations("common.nav");
  return (
    <nav
      aria-label={t("sections")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className={cn("mx-auto grid max-w-xl", isHead ? "grid-cols-5" : "grid-cols-4")}>
        {navItemsFor(isHead).map(({ href, key, icon: Icon, exact }) => {
          const active = isActive(pathname, href, exact);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  // Длинная подпись («Activity log», «Басты бет») переносится по центру, а не выходит за колонку.
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-center text-xs font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
