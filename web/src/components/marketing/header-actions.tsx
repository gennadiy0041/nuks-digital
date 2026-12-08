"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useRef, useState } from "react";
import { LogIn, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonGhost, buttonPrimary } from "./ui";

export interface HeaderLink {
  href: string;
  label: string;
}

/**
 * Правая часть шапки: «Войти» / «В кабинет», «Попробовать демо» (data-testid="demo-start") и меню для телефона и планшета.
 * На самой странице /demo кнопку в шапке не показываем: там своя главная кнопка с тем же data-testid.
 */
export function HeaderActions({
  signedIn,
  links,
  labels,
  menuExtra,
}: {
  signedIn: boolean;
  links: HeaderLink[];
  /** Дополнительный блок внизу меню телефона (переключатель языка). */
  menuExtra?: React.ReactNode;
  labels: {
    login: string;
    cabinet: string;
    demo: string;
    demoShort: string;
    menuOpen: string;
    menuClose: string;
    nav: string;
  };
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const onDemoPage = pathname === "/demo";
  const close = () => setOpen(false);

  return (
    <div
      className="ml-auto flex items-center gap-1.5 sm:gap-2"
      onKeyDown={(e) => {
        // Esc закрывает меню и возвращает фокус на кнопку меню: иначе спрятанная ссылка уносит его на <body>.
        if (e.key === "Escape" && open) {
          close();
          toggleRef.current?.focus();
        }
      }}
    >
      {signedIn ? (
        <Link href="/app" className={cn(buttonPrimary, "min-h-11 rounded-xl px-4 text-[15px]")}>
          {labels.cabinet}
        </Link>
      ) : (
        <>
          <Link
            href="/login"
            aria-current={pathname === "/login" ? "page" : undefined}
            className={cn(buttonGhost, "hidden sm:inline-flex")}
          >
            {labels.login}
          </Link>
          {!onDemoPage && (
            <Link
              href="/demo"
              data-testid="demo-start"
              className={cn(buttonPrimary, "min-h-11 rounded-xl px-4 text-[15px] sm:px-5")}
            >
              <span className="sm:hidden">{labels.demoShort}</span>
              <span className="hidden sm:inline">{labels.demo}</span>
            </Link>
          )}
        </>
      )}

      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={open ? labels.menuClose : labels.menuOpen}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex size-11 items-center justify-center rounded-xl text-foreground/85 transition-colors hover:bg-secondary xl:hidden"
      >
        {open ? <X className="size-6" aria-hidden /> : <Menu className="size-6" aria-hidden />}
      </button>

      <div
        id={menuId}
        hidden={!open}
        className="absolute inset-x-0 top-full border-b border-border bg-background shadow-[0_18px_30px_-20px_rgba(43,27,18,0.45)] xl:hidden"
      >
        <nav aria-label={labels.nav} className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
          <ul className="grid gap-1 sm:grid-cols-2">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  onClick={close}
                  className="flex min-h-12 items-center rounded-xl px-3 text-base font-medium text-foreground/85 hover:bg-secondary"
                >
                  {l.label}
                </Link>
              </li>
            ))}
            {!signedIn && (
              <li className="sm:hidden">
                <Link
                  href="/login"
                  onClick={close}
                  className="flex min-h-12 items-center gap-2 rounded-xl px-3 text-base font-semibold text-foreground hover:bg-secondary"
                >
                  <LogIn className="size-5" aria-hidden />
                  {labels.login}
                </Link>
              </li>
            )}
          </ul>
          {menuExtra}
        </nav>
      </div>
    </div>
  );
}
