/*
 * NUKS Digital — service worker. Написан вручную: без workbox, без внешних запросов (только свой origin).
 * Регистрирует components/pwa/register-sw.tsx (экран ребёнка /kid и экран занятия специалиста).
 *
 * Что кэшируем — белый список; всё, что не перечислено, идёт в сеть мимо кэша:
 *   • /_next/static/** (скрипты, стили, шрифты next/font) — cache-first: в именах файлов хэш содержимого;
 *   • /coaches/** (видео, постеры и картинки зверушек), /icons/**, /voice/**, /icon.png, /favicon.ico и
 *     /_next/image?url=/coaches|/icons — cache-first; раз в сутки файл тихо сверяется с сервером
 *     (рендеры Blender пересобираются под теми же именами). Видео отдаём с поддержкой Range (206) — так их
 *     проигрывают и Safari, и Chrome;
 *   • страницы /kid и /kid/<токен> — stale-while-revalidate: экран ребёнка открывается из кэша и без сети,
 *     свежая версия подтягивается в фоне. Токен-страницы живут в кэше не дольше 12 ч (как очередь экрана);
 *   • GET /api/kid/<токен>/state — network-first. Копия последнего ответа отдаётся, только если страницу экрана
 *     открыли из кэша без связи (тогда начальное состояние в ней старое); в остальных случаях ошибка сети
 *     доходит до экрана как есть — он честно показывает «нет связи» и копит отметки в своей очереди;
 *   • /offline — страница «нет связи» с медвежонком и её файлы (кэшируются при установке).
 * Никогда не кэшируем: POST и прочие не-GET (Server Actions, события детского экрана), /api/auth/**, остальные
 * /api/**, HTML кабинета /app/**, /parent/**, /admin/** — без связи вместо них показывается /offline.
 *
 * Видео упражнений текущего занятия докачиваются заранее (по ответу /state), чтобы экран ребёнка показывал
 * зверушку и на станциях, которые ещё не открывали.
 *
 * Обновление: поменяйте VERSION (и после правок страницы /offline — её копия хранится по версии) — новый SW
 * ставится сразу (skipWaiting), берёт открытые вкладки (clients.claim) и удаляет кэши прошлой версии. Кэши статики и медиа переживают обновление: файлы с хэшем не меняются,
 * медиа сверяются раз в сутки.
 * Режим разработки (/sw.js?dev=1): всё network-first, кэш — только запасной вариант без сети, чтобы после правок
 * кода не показывать старые файлы.
 */

const VERSION = "2026-12-08.1";
const DEV = new URL(self.location.href).searchParams.get("dev") === "1";

const CACHE = {
  static: "nuks-static-v1",
  media: "nuks-media-v1",
  pages: "nuks-pages-v1",
  state: "nuks-state-v1",
  offline: "nuks-offline-" + VERSION,
  meta: "nuks-meta-v1",
};
const KEEP = new Set(Object.values(CACHE));
/** Предел записей: старые вытесняются первыми (Cache API хранит записи в порядке добавления). */
const LIMIT = { [CACHE.static]: 400, [CACHE.media]: 300, [CACHE.pages]: 24, [CACHE.state]: 24 };

const OFFLINE_URL = "/offline";
const ORIGIN = self.location.origin;
const DAY_MS = 24 * 3600 * 1000;
/** Страницы и состояние экрана ребёнка — не дольше 12 ч (как очередь отметок, lib/kid/outbox.ts). */
const KID_TTL_MS = 12 * 3600 * 1000;
/** Сколько ждать первый опрос состояния после показа страницы экрана из кэша. */
const SHELL_GRACE_MS = 60 * 1000;
/** Метка времени записи в кэше (для «раз в сутки» и 12 ч). */
const STAMP = "x-nuks-sw-at";
const MATCH = { ignoreVary: true };

/* ───────────────────────── установка и активация ───────────────────────── */

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      try {
        await precacheOffline();
      } catch {
        // Без связи установка всё равно завершается: страницу «нет связи» докэширует следующее сообщение страницы.
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith("nuks-") && !KEEP.has(n)).map((n) => caches.delete(n)));
      await purgeExpired();
      if (self.registration.navigationPreload) {
        try {
          await self.registration.navigationPreload.enable();
        } catch {
          /* не поддерживается — переходы просто идут обычным запросом */
        }
      }
      await self.clients.claim();
    })(),
  );
});

/* ───────────────────────── маршрутизация ───────────────────────── */

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== ORIGIN) return;

  if (request.mode === "navigate") {
    event.respondWith(navigate(event, url));
    return;
  }
  switch (routeOf(url)) {
    case "static":
      event.respondWith(DEV ? networkFirst(event, CACHE.static) : cacheFirst(event, CACHE.static));
      return;
    case "media":
      event.respondWith(media(event, url));
      return;
    case "fresh":
      event.respondWith(networkFirst(event, CACHE.media));
      return;
    case "state":
      event.respondWith(kidState(event, url));
      return;
    default:
    // Всё остальное (RSC-запросы, /api/**, Server Actions) — мимо SW.
  }
});

/** @returns {"static" | "media" | "fresh" | "state" | null} */
function routeOf(url) {
  const p = url.pathname;
  if (p.startsWith("/_next/static/")) return "static";
  if (p.startsWith("/coaches/") || p.startsWith("/icons/") || p === "/icon.png" || p === "/favicon.ico") return "media";
  if (p.startsWith("/voice/")) return p.endsWith("/manifest.json") ? "fresh" : "media";
  if (p === "/_next/image") return /^\/(coaches|icons)\/[\w./-]+$/.test(url.searchParams.get("url") || "") ? "media" : null;
  if (/^\/api\/kid\/[A-Za-z0-9_-]+\/state$/.test(p)) return "state";
  return null;
}

function isKidPage(url) {
  return url.pathname === "/kid" || /^\/kid\/[A-Za-z0-9_-]+$/.test(url.pathname);
}

function tokenOf(pathname) {
  const m = /^\/(?:api\/)?kid\/([A-Za-z0-9_-]+)(?:\/state)?$/.exec(pathname);
  return m ? m[1] : null;
}

/* ───────────────────────── переходы между страницами ───────────────────────── */

/** Ответ сети на переход: заранее начатый запрос (navigation preload) или обычный. */
async function fromNetwork(event) {
  const preloaded = await event.preloadResponse;
  if (preloaded) return preloaded;
  return fetch(event.request);
}

async function navigate(event, url) {
  if (!isKidPage(url) || url.searchParams.has("_rsc")) {
    try {
      return await fromNetwork(event);
    } catch {
      return offlinePage();
    }
  }

  // Экран ребёнка: stale-while-revalidate (в разработке — сначала сеть).
  const update = fromNetwork(event).then(async (response) => {
    if (response.ok && response.status === 200 && response.type === "basic" && !response.redirected) {
      await putTrim(CACHE.pages, url.href, stamped(response.clone()));
    }
    return response;
  });
  update.catch(() => undefined); // ошибку сети разбираем ниже; здесь — чтобы не было «необработанного» отказа
  const cached = await matchFresh(CACHE.pages, url.href, url.pathname === "/kid" ? Infinity : KID_TTL_MS);
  if (cached && !DEV) {
    event.waitUntil(update.catch(() => undefined));
    rememberShell(url);
    return cached;
  }
  try {
    return await update;
  } catch {
    if (cached) {
      rememberShell(url);
      return cached;
    }
    return offlinePage();
  }
}

async function offlinePage() {
  const cache = await caches.open(CACHE.offline);
  const page = await cache.match(OFFLINE_URL, MATCH);
  // Страницы нет (SW ставили без связи) — пусть браузер покажет свою страницу «нет сети».
  return page || Response.error();
}

/* ───────────────────────── статика и медиа ───────────────────────── */

async function cacheFirst(event, cacheName) {
  const cached = await caches.match(event.request, MATCH);
  if (cached) return cached;
  const response = await fetch(event.request);
  if (response.ok && response.status === 200 && response.type === "basic") {
    event.waitUntil(putTrim(cacheName, event.request.url, response.clone()));
  }
  return response;
}

async function networkFirst(event, cacheName) {
  try {
    const response = await fetch(event.request);
    if (response.ok && response.status === 200 && response.type === "basic") {
      event.waitUntil(putTrim(cacheName, event.request.url, stamped(response.clone())));
    }
    return response;
  } catch (error) {
    const cached = await caches.match(event.request, MATCH);
    if (cached) return cached;
    throw error;
  }
}

/** Видео, постеры, картинки зверушек, иконки, озвучка. Range-запросы видео отдаются из кэша частями (206). */
async function media(event, url) {
  const request = event.request;
  const range = request.headers.get("range");
  const key = url.href;
  // Во всех кэшах: картинка страницы «нет связи» лежит в кэше этой страницы, а не в медиа.
  const cached = await caches.match(key, MATCH);

  if (cached && !DEV) {
    if (age(cached) > DAY_MS) event.waitUntil(refresh(key));
    return range ? partial(cached, range) : cached;
  }
  try {
    const response = await fetch(request);
    if (range || response.status === 206) {
      // Частичный ответ в кэш не кладётся — полную копию скачиваем отдельно, в фоне.
      if (response.ok) event.waitUntil(warm(key));
    } else if (response.ok && response.status === 200 && response.type === "basic") {
      event.waitUntil(putTrim(CACHE.media, key, stamped(response.clone())));
    }
    return response;
  } catch (error) {
    const fallback =
      cached || (await caches.match(key, MATCH)) || (url.pathname === "/_next/image" ? await similarImage(url) : undefined);
    if (fallback) return range ? partial(fallback, range) : fallback;
    throw error;
  }
}

/**
 * Без связи картинки next/image другой ширины нет в кэше (например, планшет повернули — srcset выбрал другую):
 * отдаём ближайшую по ширине копию той же картинки или сам исходный файл, если он в кэше.
 */
async function similarImage(url) {
  const src = url.searchParams.get("url") || "";
  const want = Number(url.searchParams.get("w")) || 0;
  const cache = await caches.open(CACHE.media);
  let best = null;
  let bestDiff = Infinity;
  for (const request of await cache.keys()) {
    const u = new URL(request.url);
    if (u.pathname !== "/_next/image" || u.searchParams.get("url") !== src) continue;
    const diff = Math.abs((Number(u.searchParams.get("w")) || 0) - want);
    if (diff < bestDiff) {
      best = request;
      bestDiff = diff;
    }
  }
  if (best) return cache.match(best, MATCH);
  return caches.match(ORIGIN + src, MATCH);
}

const inFlight = new Set();

/**
 * Запрос самого SW за файлом для кэша. Оптимизатор next/image выбирает формат по заголовку Accept: на запрос
 * «любой формат» (так fetch из SW спрашивает по умолчанию) он отдаёт JPEG без прозрачности — зверушка на чёрном
 * фоне. Поэтому просим WebP, как браузер (его понимают все поддерживаемые планшеты): в кэше записи хранятся без
 * учёта Vary, и копия должна подходить странице.
 */
function fetchForCache(key, init = {}) {
  const headers = new Headers(init.headers);
  if (new URL(key, ORIGIN).pathname === "/_next/image") headers.set("Accept", "image/webp,image/*,*/*;q=0.8");
  return fetch(key, { credentials: "same-origin", ...init, headers });
}

/** Положить в кэш полную копию файла (без Range), если её ещё нет. */
async function warm(key) {
  if (inFlight.has(key)) return;
  inFlight.add(key);
  try {
    if (await caches.match(key, MATCH)) return;
    const response = await fetchForCache(key);
    if (response.ok && response.status === 200) await putTrim(CACHE.media, key, stamped(response));
  } catch {
    /* нет связи — докачаем в другой раз */
  } finally {
    inFlight.delete(key);
  }
}

/** Раз в сутки: сверить файл с сервером (обычно это дешёвый ответ 304 из HTTP-кэша браузера). */
async function refresh(key) {
  if (inFlight.has(key)) return;
  inFlight.add(key);
  try {
    const response = await fetchForCache(key, { cache: "no-cache" });
    if (response.ok && response.status === 200) await putTrim(CACHE.media, key, stamped(response));
  } catch {
    /* нет связи — остаётся прежняя копия */
  } finally {
    inFlight.delete(key);
  }
}

/** Ответ 206 на Range-запрос из полной копии в кэше. */
async function partial(response, header) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  const body = await response.arrayBuffer();
  const size = body.byteLength;
  const headers = new Headers(response.headers);
  headers.delete(STAMP);
  if (!m || (m[1] === "" && m[2] === "")) return new Response(body, { status: 200, headers });
  let start;
  let end;
  if (m[1] === "") {
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
  }
  headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size);
  headers.set("Content-Length", String(end - start + 1));
  headers.set("Accept-Ranges", "bytes");
  return new Response(body.slice(start, end + 1), { status: 206, statusText: "Partial Content", headers });
}

/* ───────────────────────── состояние экрана ребёнка ───────────────────────── */

/** Токены, чья страница экрана только что показана из кэша (время показа). */
const shellShownAt = new Map();
/** Последний сохранённый ответ /state по токену — чтобы не писать на диск каждые 1,5 с одно и то же. */
const lastState = new Map();
/** Набор уже докачанных файлов занятия по токену. */
const warmedFor = new Map();

function rememberShell(url) {
  const token = tokenOf(url.pathname);
  if (token) shellShownAt.set(token, Date.now());
}

async function kidState(event, url) {
  const token = tokenOf(url.pathname);
  const key = ORIGIN + url.pathname;
  try {
    const response = await fetch(event.request);
    if (response.status === 404) {
      // Занятие закрыто или экран подключили заново: копии страницы и состояния больше не нужны.
      event.waitUntil(forget(token));
    } else if (response.ok && response.status === 200) {
      shellShownAt.delete(token);
      event.waitUntil(saveState(token, key, response.clone()));
    }
    return response;
  } catch (error) {
    const shownAt = shellShownAt.get(token);
    if (shownAt !== undefined && Date.now() - shownAt < SHELL_GRACE_MS) {
      // Один раз: страница из кэша несёт старое начальное состояние, отдаём последнее известное.
      shellShownAt.delete(token);
      const cached = await matchFresh(CACHE.state, key, KID_TTL_MS);
      if (cached) return cached;
    }
    throw error;
  }
}

async function saveState(token, key, response) {
  const text = await response.text();
  if (lastState.get(token) === text) return;
  lastState.set(token, text);
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  headers.set(STAMP, String(Date.now()));
  await putTrim(CACHE.state, key, new Response(text, { status: 200, headers }));
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    return;
  }
  await warmLesson(token, data && data.state);
}

/** Заранее скачать постеры и видео всех станций занятия (в одном формате — том, что играет устройство). */
async function warmLesson(token, state) {
  if (!state || !Array.isArray(state.stations)) return;
  const format = await videoFormat();
  const urls = [];
  for (const station of state.stations) {
    const m = station && station.media;
    if (!m) continue;
    if (m.poster) urls.push(m.poster);
    if (format !== "mp4" && m.webm) urls.push(m.webm);
    if (format !== "webm" && m.mp4) urls.push(m.mp4);
    if (format === "webm" && !m.webm && m.mp4) urls.push(m.mp4);
  }
  const list = [...new Set(urls.filter((u) => typeof u === "string" && /^\/coaches\/[\w./-]+$/.test(u)))].slice(0, 60);
  const signature = list.join("|");
  if (!list.length || warmedFor.get(token) === signature) return;
  warmedFor.set(token, signature);
  for (const path of list) await warm(ORIGIN + path);
}

async function forget(token) {
  if (!token) return;
  shellShownAt.delete(token);
  lastState.delete(token);
  warmedFor.delete(token);
  const state = await caches.open(CACHE.state);
  await state.delete(ORIGIN + "/api/kid/" + token + "/state", MATCH);
  const pages = await caches.open(CACHE.pages);
  for (const request of await pages.keys()) {
    if (new URL(request.url).pathname === "/kid/" + token) await pages.delete(request, MATCH);
  }
}

/* ───────────────────────── сообщения от страниц ───────────────────────── */

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;
  if (data.type === "NUKS_PREFS") {
    event.waitUntil(
      (async () => {
        if (data.video === "webm" || data.video === "mp4") await setVideoFormat(data.video);
        // Страница экрана ребёнка и его состояние не лежат на планшете дольше 12 ч, даже если их больше не открывали.
        await purgeExpired();
        const cache = await caches.open(CACHE.offline);
        if (!(await cache.match(OFFLINE_URL, MATCH))) {
          try {
            await precacheOffline();
          } catch {
            /* снова без связи — попробуем при следующем сообщении */
          }
        }
      })(),
    );
  } else if (data.type === "NUKS_CACHE_URLS" && Array.isArray(data.urls)) {
    event.waitUntil(cacheUrls(data.urls.slice(0, 200)));
  }
});

/** Страница экрана ребёнка уже загрузилась до того, как SW начал её обслуживать: докладываем её файлы в кэш. */
async function cacheUrls(list) {
  for (const raw of list) {
    if (typeof raw !== "string") continue;
    let url;
    try {
      url = new URL(raw, ORIGIN);
    } catch {
      continue;
    }
    if (url.origin !== ORIGIN) continue;
    url.hash = "";
    try {
      const route = routeOf(url);
      if (route === "static") {
        if (!(await caches.match(url.href, MATCH))) {
          const response = await fetch(url.href, { credentials: "same-origin" });
          if (response.ok && response.status === 200) await putTrim(CACHE.static, url.href, response);
        }
      } else if (route === "media") {
        await warm(url.href);
      } else if (isKidPage(url) && !url.searchParams.has("_rsc")) {
        if (!(await matchFresh(CACHE.pages, url.href, url.pathname === "/kid" ? Infinity : KID_TTL_MS))) {
          const response = await fetch(url.href, { credentials: "same-origin" });
          if (response.ok && response.status === 200 && !response.redirected) {
            await putTrim(CACHE.pages, url.href, stamped(response));
          }
        }
      }
    } catch {
      /* нет связи — не страшно, докэшируется при следующем открытии */
    }
  }
}

/* ───────────────────────── страница «нет связи» ───────────────────────── */

async function precacheOffline() {
  const cache = await caches.open(CACHE.offline);
  const response = await fetch(OFFLINE_URL, { cache: "no-store", credentials: "same-origin" });
  if (!response.ok) throw new Error("offline page: " + response.status);
  const html = await response.clone().text();
  const assets = new Set();
  for (const m of html.matchAll(/(?:href|src)="(\/(?:_next\/static|coaches|icons)\/[^"#]+)"/g)) {
    assets.add(m[1].replace(/&amp;/g, "&"));
  }
  const fonts = new Set();
  for (const path of assets) {
    const asset = await fetch(path, { credentials: "same-origin" });
    if (!asset.ok) continue;
    if (/\.css(\?|$)/.test(path)) {
      // Шрифты next/font: в CSS адреса относительные («../media/….woff2») — разрешаем от адреса файла стилей.
      const css = await asset.clone().text();
      const base = new URL(path, ORIGIN);
      for (const m of css.matchAll(/url\(\s*["']?([^)"'\s]+)["']?\s*\)/g)) {
        try {
          const font = new URL(m[1], base);
          if (font.origin === ORIGIN && font.pathname.startsWith("/_next/static/media/")) fonts.add(font.pathname);
        } catch {
          /* не адрес (например, url(#id) в SVG-фильтре) */
        }
      }
    }
    await cache.put(path, asset);
  }
  for (const path of fonts) {
    try {
      const font = await fetch(path, { credentials: "same-origin" });
      if (font.ok) await cache.put(path, font);
    } catch {
      /* шрифт не обязателен: есть системный запасной */
    }
  }
  // Сама страница — последней: её наличие означает, что всё нужное для показа уже в кэше.
  await cache.put(OFFLINE_URL, response);
}

/* ───────────────────────── мелочи ───────────────────────── */

/** Копия ответа с меткой времени. Тело уже распаковано — заголовки сжатия и длины снимаем. */
function stamped(response) {
  const headers = new Headers(response.headers);
  headers.delete("content-encoding");
  headers.delete("content-length");
  headers.set(STAMP, String(Date.now()));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function age(response) {
  const at = Number(response.headers.get(STAMP));
  return Number.isFinite(at) && at > 0 ? Date.now() - at : Infinity;
}

/** Запись из кэша cacheName, если она моложе maxAge; устаревшая удаляется. */
async function matchFresh(cacheName, key, maxAge) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(key, MATCH);
  if (!cached) return undefined;
  if (maxAge !== Infinity && age(cached) > maxAge) {
    await cache.delete(key, MATCH);
    return undefined;
  }
  return cached;
}

/** Положить в кэш и вытеснить самые старые записи сверх предела. */
async function putTrim(cacheName, key, response) {
  const cache = await caches.open(cacheName);
  await cache.put(key, response);
  const limit = LIMIT[cacheName];
  if (!limit) return;
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - limit; i++) await cache.delete(keys[i], MATCH);
}

/** Удалить устаревшие страницы и состояния экрана ребёнка (данные ребёнка не лежат на планшете дольше 12 ч). */
async function purgeExpired() {
  for (const name of [CACHE.pages, CACHE.state]) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      if (new URL(request.url).pathname !== "/kid") await matchFresh(name, request, KID_TTL_MS);
    }
  }
}

let format = null;

async function videoFormat() {
  if (format) return format;
  try {
    const saved = await (await caches.open(CACHE.meta)).match("/__nuks/video-format", MATCH);
    if (saved) format = await saved.text();
  } catch {
    /* нет записи — скачаем оба формата */
  }
  return format;
}

async function setVideoFormat(value) {
  if (format === value) return;
  format = value;
  await (await caches.open(CACHE.meta)).put("/__nuks/video-format", new Response(value));
}
