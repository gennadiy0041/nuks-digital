import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { STOP_REASONS, exerciseText, getExercise, stopReasonText, type Lang } from "@nuks/engine";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import ruCabinet from "../../../messages/ru/cabinet.json";
import kkCabinet from "../../../messages/kk/cabinet.json";
import enCabinet from "../../../messages/en/cabinet.json";
import {
  ACTION_GROUPS,
  AUDIT_ACTIONS,
  actionMessageKey,
  actorHint,
  actorLabel,
  auditDetails,
  auditLabel,
  groupsOf,
  type Translate,
} from "./audit-format";

const LOCALES = ["ru", "kk", "en"] as const;
type Locale = (typeof LOCALES)[number];
type Messages = { [key: string]: Messages | string | string[] };
const MESSAGES: Record<Locale, Messages> = { ru: ruCabinet, kk: kkCabinet, en: enCabinet } as Record<Locale, Messages>;

/**
 * Переводчик пространства cabinet ровно на одном языке — без отката на ru, чтобы отсутствующий в kk/en ключ был виден.
 * Ошибки форматирования собираются в errors.
 */
function translator(locale: Locale): { t: Translate; errors: string[] } {
  const errors: string[] = [];
  const t = createTranslator({
    locale,
    timeZone: "Asia/Almaty",
    messages: { cabinet: MESSAGES[locale] },
    namespace: "cabinet",
    onError: (e) => errors.push(e.message),
    getMessageFallback: ({ key }) => `MISSING:${key}`,
  });
  return { t: t as unknown as Translate, errors };
}

/* ───────────────────── Действия в коде ───────────────────── */

const SRC = fileURLToPath(new URL("../../", import.meta.url));

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (name === "generated" || name === "node_modules") continue;
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

const ACTION_LITERAL = /"([a-z]+(?:\.[A-Za-z]+)+)"/g;

/**
 * Строки действий, которые код пишет в журнал: вызовы logAudit / logAuditFor / auditTx, прямые
 * prisma.auditLog.create({ data: { action: "…" } }) (в том числе тернарные), `"…" satisfies AuditAction`,
 * `const action: AuditAction = "…"`.
 */
function actionsInSource(): Map<string, string> {
  const found = new Map<string, string>();
  const add = (action: string, file: string) => {
    if (!found.has(action)) found.set(action, path.relative(SRC, file));
  };
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/(?<!function )\b(?:logAudit|logAuditFor|auditTx)\(([^;]*?)"([a-z]+(?:\.[A-Za-z]+)+)"/g)) add(m[2]!, file);
    for (const m of text.matchAll(/\baction:\s*"([a-z]+(?:\.[A-Za-z]+)+)"/g)) add(m[1]!, file);
    for (const m of text.matchAll(/\baction:\s*\(([^()]*)\)/g)) for (const a of m[1]!.matchAll(ACTION_LITERAL)) add(a[1]!, file);
    for (const m of text.matchAll(/"([a-z]+(?:\.[A-Za-z]+)+)"\s*satisfies AuditAction/g)) add(m[1]!, file);
    for (const m of text.matchAll(/AuditAction\s*=\s*"([^"]+)"/g)) add(m[1]!, file);
  }
  return found;
}

describe("действия журнала в коде", () => {
  const found = actionsInSource();

  it("сканер находит действия всех видов записи", () => {
    // logAudit, logAuditFor, auditTx, action: "…", тернарный action, satisfies, const action: AuditAction
    for (const a of ["plan.create", "homework.done", "staff.role", "account.register", "plan.activate", "staff.invite", "data.delete"]) {
      expect(found.has(a), a).toBe(true);
    }
    expect(found.size).toBeGreaterThanOrEqual(35);
  });

  it("каждое действие из кода есть в AUDIT_ACTIONS", () => {
    const listed = new Set<string>(AUDIT_ACTIONS);
    const unknown = [...found].filter(([a]) => !listed.has(a)).map(([a, file]) => `${a} (${file})`);
    expect(unknown, "добавьте действие в AUDIT_ACTIONS и подписи в messages/*/cabinet.json").toEqual([]);
  });
});

/* ───────────────────── Подписи и группы ───────────────────── */

describe("подписи действий", () => {
  it("AUDIT_ACTIONS без повторов", () => {
    expect(new Set(AUDIT_ACTIONS).size).toBe(AUDIT_ACTIONS.length);
  });

  it("ключ подписи: «data.request» и «data.request.resolve» не конфликтуют", () => {
    expect(actionMessageKey("data.request")).toBe("data.request");
    expect(actionMessageKey("data.request.resolve")).toBe("data.request_resolve");
    expect(actionMessageKey("exercise.homeSafe")).toBe("exercise.homeSafe");
  });

  for (const locale of LOCALES) {
    it(`у каждого действия есть подпись (${locale}), не код`, () => {
      const { t, errors } = translator(locale);
      for (const action of AUDIT_ACTIONS) {
        expect(t.has(`audit.actions.${actionMessageKey(action)}`), `${locale}: ${action}`).toBe(true);
        const label = auditLabel({ action, payload: null }, t);
        expect(label, `${locale}: ${action}`).not.toBe(action);
        expect(label).not.toMatch(/MISSING|audit\.|[{}]/);
      }
      expect(errors).toEqual([]);
    });

    it(`у каждой группы фильтра есть название (${locale})`, () => {
      const { t } = translator(locale);
      for (const g of [{ key: "all" }, ...ACTION_GROUPS]) expect(t.has(`audit.groups.${g.key}`), `${locale}: ${g.key}`).toBe(true);
    });
  }

  it("каждое действие — ровно в одной группе фильтра", () => {
    for (const action of AUDIT_ACTIONS) expect(groupsOf(action), action).toHaveLength(1);
  });

  it("группы: семья, команда и тариф; тариф не попадает в «AI-план»", () => {
    expect(groupsOf("plan.request")).toEqual(["team"]);
    expect(groupsOf("plan.activate")).toEqual(["team"]);
    expect(groupsOf("plan.replace")).toEqual(["plan"]);
    expect(groupsOf("child.transfer")).toEqual(["team"]);
    expect(groupsOf("exercise.homeSafe")).toEqual(["team"]);
    expect(groupsOf("staff.join")).toEqual(["team"]);
    expect(groupsOf("data.request")).toEqual(["family"]);
    expect(groupsOf("data.request.resolve")).toEqual(["family"]);
    expect(groupsOf("homework.done")).toEqual(["family"]);
    expect(groupsOf("parent.view")).toEqual(["family"]);
    expect(groupsOf("data.export")).toEqual(["children"]);
    expect(groupsOf("report.pdf")).toEqual(["views"]);
  });

  it("в kk и en есть все ключи раздела audit из ru (и лишних нет)", () => {
    const keys = (o: Messages, prefix = ""): string[] =>
      Object.entries(o).flatMap(([k, v]) => (typeof v === "object" && !Array.isArray(v) ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
    const ru = keys(MESSAGES.ru.audit as Messages).sort();
    expect(keys(MESSAGES.kk.audit as Messages).sort()).toEqual(ru);
    expect(keys(MESSAGES.en.audit as Messages).sort()).toEqual(ru);
  });
});

/* ───────────────────── Подробности ───────────────────── */

const EX = "NX-FIN-01";
const exName = (lang: Lang) => exerciseText(getExercise(EX)!, lang).name;
const quoted = (lang: Lang) => (lang === "en" ? `“${exName(lang)}”` : `«${exName(lang)}»`);

function render(locale: Locale, action: string, payload: unknown) {
  const { t, errors } = translator(locale);
  const label = auditLabel({ action, payload }, t);
  const details = auditDetails({ action, payload }, t, locale);
  expect(errors, `${locale}: ${action}`).toEqual([]);
  for (const s of [label, ...details]) expect(s, `${locale}: ${action}`).not.toMatch(/MISSING|audit\.|[{}]/);
  return { label, details };
}

/** Записи с полезной нагрузкой, как их пишет код (lib/dal/*, api/reports). */
const SAMPLES: { action: string; payload: unknown }[] = [
  { action: "parent.invite", payload: { inviteId: "i1", relation: "мать", expiresAt: "2026-12-15T00:00:00.000Z" } },
  { action: "parent.accept", payload: { inviteId: "i1", relation: "отец", newAccount: true, alreadyGuardian: false } },
  { action: "parent.revoke", payload: { kind: "invite", inviteId: "i1" } },
  { action: "parent.revoke", payload: { kind: "guardian", relation: "законный представитель", userId: "u1" } },
  { action: "parent.view", payload: { period: "90" } },
  { action: "homework.assign", payload: { taskId: "t1", exerciseId: EX, withNote: true } },
  { action: "homework.remove", payload: { taskId: "t1", exerciseId: EX, cause: "homeSafe.off" } },
  { action: "homework.done", payload: { taskId: "t1", exerciseId: EX } },
  { action: "data.request", payload: { requestId: "r1", type: "delete" } },
  { action: "data.request.resolve", payload: { requestId: "r1", type: "export", status: "rejected" } },
  { action: "report.pdf", payload: { audience: "specialist", period: "all", locale: "en", by: "specialist" } },
  { action: "staff.invite", payload: { inviteId: "i2", role: "admin", title: "Логопед" } },
  { action: "staff.invite", payload: { inviteId: "i2", revoked: true } },
  { action: "staff.join", payload: { inviteId: "i2", memberId: "m1", role: "member", title: null, newAccount: false } },
  { action: "staff.role", payload: { memberId: "m1", name: "Айгерим", from: "member", to: "admin" } },
  { action: "staff.remove", payload: { memberId: "m1", userId: "u2", name: "Айгерим", role: "admin", title: "Дефектолог" } },
  { action: "exercise.homeSafe", payload: { exerciseId: EX, homeSafe: true, tasksDeactivated: 0 } },
  { action: "plan.request", payload: { requestId: "p1", plan: "center" } },
  { action: "plan.request", payload: { requestId: "p1", plan: "center", rejected: true, by: "platform-admin" } },
  { action: "plan.activate", payload: { requestId: "p1", plan: "private", previousPlan: "pilot", by: "platform-admin" } },
  { action: "child.transfer", payload: { from: "m1", to: "m2", fromName: null, toName: "Бекзат", lessonsMoved: 0 } },
  { action: "consent.grant", payload: { version: "2026-12-08", research: true, superseded: 1, by: "parent" } },
  { action: "consent.revoke", payload: { revoked: 1, by: "parent" } },
  { action: "kid.pair", payload: { lessonId: "l1", via: "tablet-code" } },
  { action: "lesson.stop", payload: { lessonId: "l1", position: 0, exerciseId: EX, reason: STOP_REASONS[1] } },
];

describe("подробности записей", () => {
  for (const locale of LOCALES) {
    it(`все образцы без кодов и ключей (${locale})`, () => {
      for (const s of SAMPLES) render(locale, s.action, s.payload);
    });
  }

  it("смена роли: «Имя: специалист → старший специалист»", () => {
    const p = { memberId: "m1", name: "Айгерим", from: "member", to: "admin" };
    expect(render("ru", "staff.role", p).details).toEqual(["Айгерим: специалист → старший специалист"]);
    expect(render("kk", "staff.role", p).details).toEqual(["Айгерим: маман → аға маман"]);
    expect(render("en", "staff.role", p).details).toEqual(["Айгерим: specialist → senior specialist"]);
    expect(render("ru", "staff.role", p).label).toBe("Изменена роль специалиста");
    // неизвестные роли не показываются кодом
    expect(render("ru", "staff.role", { name: "Айгерим", from: "boss", to: "admin" }).details).toEqual(["Айгерим"]);
  });

  it("приглашение, вступление и уход специалиста", () => {
    expect(render("ru", "staff.invite", { role: "admin", title: "Логопед" }).details).toEqual(["роль: старший специалист", "Логопед"]);
    expect(render("ru", "staff.invite", { inviteId: "i", revoked: true })).toEqual({ label: "Отозвано приглашение специалиста", details: [] });
    expect(render("en", "staff.join", { role: "member", title: "Дефектолог", newAccount: true }).details).toEqual([
      "role: specialist",
      "Дефектолог",
      "new account",
    ]);
    expect(render("ru", "staff.remove", { name: "Бекзат", role: "member", title: null }).details).toEqual(["Бекзат", "роль: специалист"]);
  });

  it("передача ребёнка", () => {
    const p = { from: "m1", to: "m2", fromName: "Алия", toName: "Бекзат", lessonsMoved: 2 };
    expect(render("ru", "child.transfer", p).details).toEqual(["Алия → Бекзат", "передано запланированных занятий: 2"]);
    expect(render("en", "child.transfer", { ...p, fromName: null, lessonsMoved: 0 }).details).toEqual(["no lead specialist → Бекзат"]);
  });

  it("«можно давать домой»: упражнение на языке интерфейса", () => {
    for (const locale of LOCALES) {
      const off = render(locale, "exercise.homeSafe", { exerciseId: EX, homeSafe: false, tasksDeactivated: 2 });
      expect(off.details[0]).toBe(quoted(locale));
    }
    expect(render("ru", "exercise.homeSafe", { exerciseId: EX, homeSafe: false, tasksDeactivated: 2 }).details).toEqual([
      quoted("ru"),
      "больше не даётся домой",
      "снято заданий домой: 2",
    ]);
    expect(render("en", "exercise.homeSafe", { exerciseId: EX, homeSafe: true, tasksDeactivated: 0 }).details).toEqual([
      quoted("en"),
      "can be given for home",
    ]);
    expect(render("ru", "homework.remove", { exerciseId: EX, cause: "homeSafe.off" }).details).toEqual([
      quoted("ru"),
      "упражнение больше не даётся домой",
    ]);
  });

  it("тариф: заявка, отказ, подключение", () => {
    expect(render("ru", "plan.request", { plan: "private" })).toEqual({ label: "Заявка на тариф", details: ["тариф «Частный специалист»"] });
    expect(render("ru", "plan.request", { plan: "center", rejected: true }).label).toBe("Заявка на тариф отклонена");
    const activate = { plan: "center", previousPlan: "pilot", by: "platform-admin" };
    expect(render("ru", "plan.activate", activate)).toEqual({ label: "Тариф подключён", details: ["«Пилот» → «Центр»"] });
    expect(render("kk", "plan.activate", activate).details).toEqual(["«Пилот» → «Орталық»"]);
    expect(render("en", "plan.activate", activate).details).toEqual(["“Pilot” → “Center”"]);
    expect(render("ru", "plan.request", { plan: "gold" }).details).toEqual([]);
  });

  it("семья: приглашение, доступ, запросы, PDF", () => {
    expect(render("ru", "parent.invite", { relation: "мать" }).details).toEqual(["кем приходится: мать"]);
    expect(render("kk", "parent.invite", { relation: "законный представитель" }).details).toEqual(["балаға кім болады: заңды өкіл"]);
    expect(render("en", "parent.invite", { relation: "отец" }).details).toEqual(["relation: father"]);
    expect(render("ru", "parent.revoke", { kind: "invite" })).toEqual({ label: "Отозвано приглашение родителя", details: [] });
    expect(render("ru", "parent.revoke", { kind: "guardian", relation: "отец" })).toEqual({
      label: "Закрыт доступ родителя",
      details: ["кем приходится: отец"],
    });
    expect(render("ru", "parent.revoke", {}).label).toBe("Закрыт доступ родителя или отозвано приглашение");
    expect(render("ru", "data.request", { type: "export" }).details).toEqual(["выгрузка данных"]);
    expect(render("ru", "data.request.resolve", { type: "delete", status: "done" })).toEqual({
      label: "Запрос родителя обработан",
      details: ["удаление данных", "запрос выполнен"],
    });
    expect(render("ru", "report.pdf", { audience: "parent", period: "30", locale: "kk", by: "parent" }).details).toEqual([
      "для родителя",
      "за 30 дней",
      "язык: казахский",
    ]);
    expect(render("en", "report.pdf", { audience: "specialist", period: "all", locale: "ru", by: "specialist" }).details).toEqual([
      "for the specialist",
      "all time",
      "language: Russian",
    ]);
    expect(render("kk", "parent.view", { period: "14" }).details).toEqual(["соңғы 14 күн"]);
    expect(render("ru", "homework.assign", { exerciseId: EX, withNote: true }).details).toEqual([quoted("ru"), "с заметкой для родителя"]);
    expect(render("ru", "homework.done", { exerciseId: EX }).label).toBe("Родитель отметил «Мы сделали»");
  });

  it("согласие, оформленное или отозванное родителем, помечено", () => {
    expect(render("ru", "consent.revoke", { revoked: 1, by: "parent" }).label).toBe("Согласие отозвано — обработка остановлена (родитель)");
    expect(render("ru", "consent.revoke", { revoked: 1 }).label).toBe("Согласие отозвано — обработка остановлена");
    expect(render("ru", "consent.grant", { version: "1", research: false, superseded: 1, by: "parent" }).label).toBe(
      "Оформлено новое согласие законного представителя (родитель)",
    );
    expect(render("en", "consent.grant", { version: "1", research: false, by: "parent" }).label).toBe(
      "Legal guardian’s consent recorded (by parent)",
    );
    expect(render("kk", "consent.revoke", { by: "parent" }).label).toMatch(/\(ата-ана\)$/);
  });

  it("стандартная причина остановки переводится, свой текст — как есть", () => {
    const reason = STOP_REASONS[1]!;
    expect(render("ru", "lesson.stop", { exerciseId: EX, reason }).details).toEqual([quoted("ru"), `причина: ${reason}`]);
    expect(render("en", "lesson.stop", { exerciseId: EX, reason }).details).toEqual([quoted("en"), `reason: ${stopReasonText(reason, "en")}`]);
    expect(render("en", "lesson.stop", { exerciseId: EX, reason: `${reason}: после бега` }).details[1]).toBe(
      `reason: ${stopReasonText(reason, "en")}: после бега`,
    );
    expect(render("kk", "lesson.stop", { exerciseId: EX, reason: "свой текст" }).details[1]).toBe("себебі: свой текст");
  });

  it("решения по AI-плану — как раньше (ru без изменений)", () => {
    const other = "NX-CRS-01";
    const name = (id: string) => exerciseText(getExercise(id)!, "ru").name;
    expect(render("ru", "plan.replace", { lessonId: "l", position: 1, from: EX, to: other }).details).toEqual([
      `«${name(EX)}» → «${name(other)}»`,
      "позиция 2",
    ]);
    expect(render("ru", "plan.accept", { lessonId: "l", all: true, exercises: [EX, other] }).details).toEqual([
      "приняты все упражнения плана",
      "2 упражнения",
    ]);
    expect(render("ru", "kid.pair", { lessonId: "l", mode: "code" }).details).toEqual(["планшет ребёнка по коду"]);
    expect(render("ru", "kid.pair", { lessonId: "l", via: "tablet-code" }).details).toEqual(["код введён на планшете ребёнка"]);
  });
});

/* ───────────────────── Автор записи ───────────────────── */

describe("автор записи", () => {
  it("по смыслу действия: родитель, администратор платформы", () => {
    expect(actorHint({ action: "plan.activate", payload: { by: "platform-admin" } })).toBe("platformAdmin");
    expect(actorHint({ action: "plan.request", payload: { rejected: true, by: "platform-admin" } })).toBe("platformAdmin");
    expect(actorHint({ action: "consent.revoke", payload: { by: "parent" } })).toBe("parent");
    expect(actorHint({ action: "report.pdf", payload: { by: "parent" } })).toBe("parent");
    expect(actorHint({ action: "report.pdf", payload: { by: "specialist" } })).toBeNull();
    for (const action of ["parent.accept", "parent.view", "homework.done", "data.request"]) {
      expect(actorHint({ action, payload: null }), action).toBe("parent");
    }
    expect(actorHint({ action: "parent.invite", payload: {} })).toBeNull();
    expect(actorHint({ action: "staff.join", payload: {} })).toBeNull();
  });

  for (const locale of LOCALES) {
    it(`подписи автора (${locale}) — живой человек не «Система»`, () => {
      const { t, errors } = translator(locale);
      const system = t("common.systemActor");
      const labels = [
        actorLabel("parent", "Айгерим", t),
        actorLabel("parent", null, t),
        actorLabel("platformAdmin", "QA", t),
        actorLabel("former", "Бекзат", t),
        actorLabel("former", null, t),
        actorLabel("member", "Алия", t),
        actorLabel("unknown", null, t),
      ];
      for (const l of labels) {
        expect(l).not.toBe(system);
        expect(l).not.toMatch(/MISSING|[{}]/);
      }
      expect(labels[0]).toContain("Айгерим");
      expect(labels[3]).toContain("Бекзат");
      expect(labels[5]).toBe("Алия");
      expect(actorLabel("system", null, t)).toBe(system);
      expect(errors).toEqual([]);
    });
  }

  it("ru: «Айгерим (родитель)», «Администратор платформы», «Бекзат (не в команде)»", () => {
    const { t } = translator("ru");
    expect(actorLabel("parent", "Айгерим", t)).toBe("Айгерим (родитель)");
    expect(actorLabel("parent", " ", t)).toBe("Родитель");
    expect(actorLabel("platformAdmin", "qa", t)).toBe("Администратор платформы");
    expect(actorLabel("former", "Бекзат", t)).toBe("Бекзат (не в команде)");
    expect(actorLabel("unknown", null, t)).toBe("Пользователь");
  });
});
