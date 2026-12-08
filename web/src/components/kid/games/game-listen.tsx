"use client";

import { Volume2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { KidLang } from "@/lib/kid/types";
import { voice } from "@/lib/voice";
import { useSpeaking, useVoiceSource } from "@/lib/voice/use-voice";
import { cn } from "@/lib/utils";

/**
 * «Послушать ещё раз» для правила мини-игры: круглая кнопка 64 px. Играет и при выключенном звуке — по нажатию.
 * Скрыта, если озвучить нечем (нет записи и локального голоса устройства).
 */
export function GameListenButton({ text, voiceKey, lang }: { text: string; voiceKey: string; lang: KidLang }) {
  const t = useTranslations("kid.games");
  const hasVoice = useVoiceSource(lang, voiceKey);
  const speaking = useSpeaking();
  if (!hasVoice) return null;
  return (
    <button
      type="button"
      data-testid="game-listen"
      aria-label={t("listen")}
      onClick={() => void voice.speak(text, { lang, key: voiceKey, force: true })}
      className={cn("kid-btn kid-btn-soft size-16 shrink-0", speaking && "bg-[#e9eff5]")}
    >
      <Volume2 className="size-7" aria-hidden />
    </button>
  );
}
