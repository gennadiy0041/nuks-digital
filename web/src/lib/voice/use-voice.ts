"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { voice, type SpeakOptions, type VoiceLang } from "./index";

/** React-обёртка над озвучкой: состояние «говорит», повтор последней фразы. */
export function useVoice() {
  const [speaking, setSpeaking] = useState(false);
  const [last, setLast] = useState<{ text: string; opts?: SpeakOptions } | null>(null);

  useEffect(() => voice.subscribe(setSpeaking), []);
  useEffect(() => () => voice.cancel(), []);

  const speak = useCallback((text: string, opts?: SpeakOptions) => {
    setLast({ text, opts });
    return voice.speak(text, opts);
  }, []);

  const replay = useCallback(() => {
    if (last) return voice.speak(last.text, last.opts);
    return Promise.resolve(false);
  }, [last]);

  return { speaking, speak, replay, cancel: () => voice.cancel(), canSynthesize: voice.canSynthesize.bind(voice) };
}

const subscribeSources = (fn: () => void) => voice.subscribeSources(fn);

/**
 * Есть ли чем озвучить фразу (запись по ключу или голос устройства). Обновляется, когда браузер подгрузит голоса.
 * На сервере — false (кнопка «Послушать ещё раз» появляется после гидрации).
 */
export function useVoiceSource(lang: VoiceLang, key?: string): boolean {
  return useSyncExternalStore(
    subscribeSources,
    () => voice.hasSource(lang, key),
    () => false,
  );
}

/** Озвучка сейчас говорит. */
export function useSpeaking(): boolean {
  return useSyncExternalStore(
    (fn) => voice.subscribe(() => fn()),
    () => voice.speaking,
    () => false,
  );
}
