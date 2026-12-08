"use client";

/**
 * Озвучка детского режима. Приоритет источников:
 *   1. записанный файл /voice/<lang>/<file> из манифеста /voice/<lang>/manifest.json (живой голос или качественный TTS);
 *   2. голос устройства (Web Speech API) — только ЛОКАЛЬНЫЙ (localService): облачные голоса («Google русский»,
 *      «… Online (Natural)») отправили бы тексты с планшета ребёнка во внешний сервис. Только для ru (и en);
 *      для kk синтез не используем, пока не выбран качественный голос;
 *   3. ничего — текст остаётся на экране, кнопка «Послушать ещё раз» скрыта.
 * Ключи записей: "<exerciseId>.name" — название упражнения, "kid.<фраза>" и "game.<фраза>" — фразы интерфейса
 * (например, "kid.start", "kid.station.hint", "kid.cheer.0", "game.gonogo.intro").
 * Манифест: { "<ключ>": "<файл в той же папке>" }.
 * Ограничения браузеров учтены: голоса подгружаются асинхронно (voiceschanged), iOS требует жеста пользователя
 * (unlock() в обработчике «Начать»), Chrome обрывает длинные фразы — режем текст по предложениям.
 * Включена ли озвучка, решает экран занятия (кнопка звука, см. lib/kid/sounds.ts); сама озвучка ничего не хранит.
 */

export type VoiceLang = "ru" | "kk" | "en";

export interface SpeakOptions {
  lang?: VoiceLang;
  /** Ключ записанного файла (например, "NX-MOT-01.name"). */
  key?: string;
  rate?: number;
  onEnd?: () => void;
  /** Озвучить, даже если звук выключен: явное нажатие «Послушать ещё раз». */
  force?: boolean;
}

type Listener = (speaking: boolean) => void;
type SourcesListener = () => void;

const BCP47: Record<VoiceLang, string> = { ru: "ru-RU", kk: "kk-KZ", en: "en-US" };
const TTS_ALLOWED: Record<VoiceLang, boolean> = { ru: true, kk: false, en: true };

function splitSentences(text: string): string[] {
  const parts = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    if (p.length <= 180) out.push(p);
    else out.push(...(p.match(/.{1,180}(\s|$)/g) ?? [p]).map((s) => s.trim()));
  }
  return out;
}

class VoiceController {
  private audio: HTMLAudioElement | null = null;
  private voices: SpeechSynthesisVoice[] = [];
  private manifests = new Map<VoiceLang, Promise<Record<string, string> | null>>();
  private loadedManifests = new Map<VoiceLang, Record<string, string>>();
  private listeners = new Set<Listener>();
  private sourceListeners = new Set<SourcesListener>();
  private speakingNow = false;
  private initialized = false;
  /** Меняется, когда подгрузились голоса или манифест: для useSyncExternalStore. */
  sourcesVersion = 0;
  enabled = true;

  private init() {
    if (this.initialized || typeof window === "undefined") return;
    this.initialized = true;
    if ("speechSynthesis" in window) {
      const load = () => {
        this.voices = window.speechSynthesis.getVoices();
        this.bumpSources();
      };
      load();
      window.speechSynthesis.addEventListener?.("voiceschanged", load);
    }
  }

  private bumpSources() {
    this.sourcesVersion += 1;
    this.sourceListeners.forEach((fn) => fn());
  }

  /** Подписка на появление источников озвучки (голоса устройства, манифест записей). */
  subscribeSources(fn: SourcesListener) {
    this.init();
    this.sourceListeners.add(fn);
    return () => {
      this.sourceListeners.delete(fn);
    };
  }

  /** Есть ли чем озвучить этот язык (без записанных файлов). */
  canSynthesize(lang: VoiceLang = "ru"): boolean {
    this.init();
    if (!TTS_ALLOWED[lang] || typeof window === "undefined" || !("speechSynthesis" in window)) return false;
    return this.pickVoice(lang) !== null;
  }

  /** Есть ли источник для фразы: запись по ключу или голос устройства. Синхронно (манифест — после preload). */
  hasSource(lang: VoiceLang = "ru", key?: string): boolean {
    if (key && this.loadedManifests.get(lang)?.[key]) return true;
    return this.canSynthesize(lang);
  }

  /** Заранее загрузить манифест записей языка. */
  preload(lang: VoiceLang = "ru") {
    this.init();
    void this.manifest(lang);
  }

  /** Только голос, который синтезирует речь на самом устройстве; облачный не берём даже как запасной. */
  private pickVoice(lang: VoiceLang): SpeechSynthesisVoice | null {
    const code = BCP47[lang].toLowerCase();
    const short = lang;
    const local = this.voices.filter((v) => {
      if (!v.localService) return false;
      const l = v.lang.toLowerCase().replace("_", "-");
      return l === code || l.startsWith(`${short}-`) || l === short;
    });
    // Среди локальных — сначала «естественные».
    return local.find((v) => /natural|enhanced|premium/i.test(v.name)) ?? local[0] ?? null;
  }

  private manifest(lang: VoiceLang) {
    let p = this.manifests.get(lang);
    if (!p) {
      p = fetch(`/voice/${lang}/manifest.json`, { cache: "force-cache" })
        .then((r) => (r.ok ? (r.json() as Promise<Record<string, string>>) : null))
        .catch(() => null)
        .then((m) => {
          if (m && typeof m === "object") {
            this.loadedManifests.set(lang, m);
            this.bumpSources();
          }
          return m;
        });
      this.manifests.set(lang, p);
    }
    return p;
  }

  /**
   * Вызывать в обработчике жеста («Начать»): iOS разрешает звук только после касания.
   * Беззвучная «пустая» фраза — тоже только локальным голосом: голос по умолчанию может оказаться облачным,
   * и тогда даже она ушла бы во внешний сервис. Нет локального голоса — синтезом не пользуемся, разблокировать нечего.
   */
  unlock() {
    this.init();
    if (typeof window === "undefined") return;
    try {
      if ("speechSynthesis" in window) {
        // Список голосов мог ещё не прийти событием voiceschanged (iOS отдаёт его сразу) — берём свежий.
        const fresh = window.speechSynthesis.getVoices();
        if (fresh.length !== this.voices.length) {
          this.voices = fresh;
          this.bumpSources();
        }
        const local = this.voices.find((v) => v.localService);
        if (!local) return;
        const u = new SpeechSynthesisUtterance(" ");
        u.voice = local;
        u.lang = local.lang;
        u.volume = 0;
        window.speechSynthesis.speak(u);
      }
    } catch {
      /* ignore */
    }
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private setSpeaking(v: boolean) {
    this.speakingNow = v;
    this.listeners.forEach((fn) => fn(v));
  }

  get speaking() {
    return this.speakingNow;
  }

  isEnabled() {
    this.init();
    return this.enabled;
  }

  setEnabled(on: boolean) {
    this.init();
    if (this.enabled === on) return;
    this.enabled = on;
    if (!on) this.cancel();
  }

  cancel() {
    if (this.audio) {
      this.audio.onended = null;
      this.audio.pause();
      this.audio = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    this.setSpeaking(false);
  }

  /** Озвучить текст. Возвращает false, если озвучить нечем (тогда остаётся только текст на экране). */
  async speak(text: string, opts: SpeakOptions = {}): Promise<boolean> {
    this.init();
    const lang = opts.lang ?? "ru";
    this.cancel();
    if ((!this.enabled && !opts.force) || !text.trim()) return false;

    if (opts.key) {
      const m = await this.manifest(lang);
      const file = m?.[opts.key];
      if (file && /^[\w.-]+$/.test(file)) {
        const audio = new Audio(`/voice/${lang}/${file}`);
        this.audio = audio;
        audio.onended = () => {
          this.setSpeaking(false);
          opts.onEnd?.();
        };
        audio.onerror = () => this.setSpeaking(false);
        this.setSpeaking(true);
        try {
          await audio.play();
          return true;
        } catch {
          this.setSpeaking(false);
        }
      }
    }

    if (!TTS_ALLOWED[lang] || typeof window === "undefined" || !("speechSynthesis" in window)) return false;
    const voice = this.pickVoice(lang);
    if (!voice) return false;

    const chunks = splitSentences(text);
    this.setSpeaking(true);
    chunks.forEach((chunk, i) => {
      const u = new SpeechSynthesisUtterance(chunk);
      u.lang = voice.lang;
      u.voice = voice;
      u.rate = opts.rate ?? 0.92;
      u.pitch = 1.05;
      if (i === chunks.length - 1) {
        u.onend = () => {
          this.setSpeaking(false);
          opts.onEnd?.();
        };
      }
      u.onerror = () => this.setSpeaking(false);
      window.speechSynthesis.speak(u);
    });
    return true;
  }
}

export const voice = new VoiceController();
