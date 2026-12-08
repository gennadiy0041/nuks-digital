import type { FormState } from "./form";

/** Роли в заявке на пилот. В базу пишется русское название роли — его читает команда. */
export const PILOT_ROLES = ["defectologist", "psychologist", "speech", "head", "private", "parent", "other"] as const;
export type PilotRole = (typeof PILOT_ROLES)[number];

export type PilotField = "name" | "org" | "city" | "role" | "contact" | "message";
export type PilotState = FormState<PilotField, { contact: string }>;

export const PILOT_LIMITS = { name: 100, org: 150, city: 80, contact: 120, message: 1500 } as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+?[\d\s().-]{7,24}$/;
const TELEGRAM = /^(?:@|(?:https?:\/\/)?t\.me\/)?[a-zA-Z][a-zA-Z0-9_]{4,31}$/;

/** Телефон, email или Telegram (@username, t.me/username). Проверка мягкая: отсекает явный мусор. */
export function isContact(value: string): boolean {
  const s = value.trim();
  if (EMAIL.test(s)) return true;
  if (PHONE.test(s) && (s.match(/\d/g)?.length ?? 0) >= 7) return true;
  return TELEGRAM.test(s);
}
