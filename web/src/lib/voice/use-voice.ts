"use client";

import { useCallback, useEffect, useState } from "react";
import { voice, type SpeakOptions } from "./index";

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
