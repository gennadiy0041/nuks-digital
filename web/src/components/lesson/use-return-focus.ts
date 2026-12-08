"use client";

import { useCallback, useRef } from "react";

/** Сфокусировать элемент, когда он снова доступен (кнопки плана и занятия на время действия отключены). */
export function focusWhenReady(el: HTMLElement, tries = 30): void {
  if (!el.isConnected) return;
  if (el.matches(":disabled")) {
    if (tries > 0) window.setTimeout(() => focusWhenReady(el, tries - 1), 50);
    return;
  }
  el.focus();
}

/**
 * Возврат фокуса для диалогов без Radix-триггера (они открываются из состояния, часто — из нескольких мест).
 * Radix при закрытии фокусирует только свой триггер, а без него фокус падает на <body> (WCAG 2.4.3).
 *
 * remember(кнопка) — при открытии; restore(событие onCloseAutoFocus, fallback) — вернуть фокус на эту кнопку,
 * а если её уже нет (например, «Стоп» исчезает после остановки) — на fallback().
 */
export function useReturnFocus() {
  const opener = useRef<HTMLElement | null>(null);

  const remember = useCallback((el?: EventTarget | null) => {
    const target = el ?? (typeof document === "undefined" ? null : document.activeElement);
    opener.current = target instanceof HTMLElement && target !== document.body ? target : null;
  }, []);

  const restore = useCallback((event: Event, fallback?: () => HTMLElement | null | undefined) => {
    const saved = opener.current;
    opener.current = null;
    const target = saved?.isConnected ? saved : (fallback?.() ?? null);
    if (!target) return;
    event.preventDefault();
    focusWhenReady(target);
  }, []);

  return { remember, restore };
}
