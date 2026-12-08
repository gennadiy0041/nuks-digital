"use client";

import { useEffect } from "react";

/**
 * Защита детского экрана от случайных действий: без контекстного меню (долгое касание),
 * без «резинки» прокрутки и масштабирования жестом.
 */
export function KidGuards() {
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prev = { html: html.style.overscrollBehavior, body: body.style.overscrollBehavior };
    html.style.overscrollBehavior = "none";
    body.style.overscrollBehavior = "none";

    const block = (e: Event) => e.preventDefault();
    document.addEventListener("contextmenu", block);
    document.addEventListener("gesturestart", block);
    document.addEventListener("dragstart", block);

    return () => {
      html.style.overscrollBehavior = prev.html;
      body.style.overscrollBehavior = prev.body;
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("gesturestart", block);
      document.removeEventListener("dragstart", block);
    };
  }, []);

  return null;
}

/**
 * Кнопка или жест «Назад» не уводят с занятия (например, обратно в кабинет специалиста на том же устройстве).
 * Выход — только долгим нажатием на замок и кодом взрослого.
 */
export function KidBackTrap() {
  useEffect(() => {
    window.history.pushState(window.history.state, "", window.location.href);
    const onPop = () => window.history.pushState(window.history.state, "", window.location.href);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return null;
}
