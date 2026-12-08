"use client";

import { useEffect, type RefObject } from "react";

/**
 * Смена экрана в детском режиме убирает кнопку, на которой был фокус, и фокус падает на <body>: пользователь
 * клавиатуры или кнопочного переключателя начинал бы каждый экран с начала страницы. Поэтому главное действие
 * нового экрана получает фокус — только если фокуса ни на чём нет (выбор взрослого не перебиваем).
 * После касания пальцем рамка фокуса не появляется (:focus-visible), прокрутки нет (preventScroll).
 */
export function useFocusOnMount(ref: RefObject<HTMLElement | null>, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const id = window.requestAnimationFrame(() => {
      const el = ref.current;
      if (!el || el.matches(":disabled")) return;
      const active = document.activeElement;
      const lost = !active || active === document.body || active === document.documentElement;
      if (lost) el.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(id);
  }, [ref, enabled]);
}
