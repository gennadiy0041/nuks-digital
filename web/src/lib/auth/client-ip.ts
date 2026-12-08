import "server-only";
import { getIP } from "better-auth/api";

/**
 * Откуда брать адрес клиента — для ВСЕХ ограничений частоты (Better Auth, демо-вход, формы, детский экран).
 *
 * Доверяем только заголовку, который ставит наш прокси, перезаписывая значение клиента:
 * - Railway (демо): edge-прокси передаёт адрес клиента в X-Real-IP;
 * - сервер в РК: Caddy, `header_up X-Real-IP {remote_host}` в docker/Caddyfile.
 * X-Forwarded-For не используем: первое значение в нём задаёт сам клиент, и подменой можно обойти любой лимит.
 * Значение из нескольких адресов Better Auth отбрасывает (без trustedProxies цепочку не разобрать).
 */
export const IP_ADDRESS_OPTIONS = { ipAddressHeaders: ["x-real-ip"] };

/** Если доверенного адреса нет (прокси не настроен) — все такие запросы делят один общий счётчик. */
const UNKNOWN_CLIENT = "unknown";

/**
 * Адрес клиента по тем же правилам, что у Better Auth: проверка формата, IPv6 сворачивается до /64
 * (иначе один клиент перебирал бы адреса своей подсети). В разработке без прокси — 127.0.0.1.
 * Сам адрес не храните: только хэш с секретом.
 */
export function clientIp(headers: Headers): string {
  return getIP(headers, { advanced: { ipAddress: IP_ADDRESS_OPTIONS } }) ?? UNKNOWN_CLIENT;
}
