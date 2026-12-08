/**
 * Наполнение демо-организации тремя вымышленными детьми из спецификации (§8).
 * История занятий моделируется той же моделью, что работает в системе (@nuks/engine → simulateDemoChild).
 * Без "server-only": используется и демо-входом, и сидом.
 */
import { DEMO_CHILDREN, simulateDemoChild, type CoachKey, type Plan } from "@nuks/engine";
import { DEMO_CONSENT_VERSION } from "@/lib/consent";
import type { Db } from "@/lib/db-client";
import { dateAtKz, isoDate, modelToRow, toJson } from "@/lib/engine-adapter";

/** Любимые тренеры демо-детей (детский режим). */
const DEMO_COACH: Record<string, CoachKey> = { amir: "bear", alina: "owl", daniyal: "rabbit" };

function itemsFromPlan(plan: Plan, results?: { exerciseId: string; q: number | null; engagement: number | null; stopped: boolean; stopReason?: string; game?: unknown }[], completedAt?: Date) {
  return plan.items.map((it, position) => {
    const r = results?.find((x) => x.exerciseId === it.exerciseId);
    return {
      position,
      exerciseId: it.exerciseId,
      role: it.role,
      source: "ai",
      decision: results ? "accepted" : "pending",
      predicted: it.P,
      score: it.score,
      reasons: toJson(it.reasons),
      adaptations: toJson(it.adaptations),
      q: r ? (r.stopped ? null : r.q) : null,
      engagement: r?.engagement ?? null,
      stopped: r?.stopped ?? false,
      stopReason: r?.stopReason ?? null,
      gameMetrics: r?.game ? toJson(r.game) : undefined,
      completedAt: r ? completedAt : null,
    };
  });
}

export async function seedDemoOrganization(
  db: Db,
  opts: { organizationId: string; memberId: string; userId: string; now: Date },
): Promise<void> {
  const { organizationId, memberId, userId, now } = opts;

  for (const spec of DEMO_CHILDREN) {
    const sim = simulateDemoChild(spec, now);
    const [birthYear, birthMonth] = spec.birth.split("-").map(Number) as [number, number];
    const assessedAt = dateAtKz(sim.assessment.date, 9, 30);

    await db.$transaction(async (tx) => {
      const child = await tx.child.create({
        data: {
          organizationId,
          specialistId: memberId,
          displayName: spec.name,
          birthYear,
          birthMonth,
          goals: [...spec.goals],
          constraints: [...spec.constraints],
          blocked: [],
          note: spec.note,
          coach: DEMO_COACH[spec.id] ?? "bear",
          isDemo: true,
          createdAt: assessedAt,
        },
      });

      // Согласие — до первой оценки (обработка не начинается без него); версия — демо-пометка (см. DEMO_CONSENT_VERSION).
      await tx.consent.create({
        data: {
          childId: child.id,
          version: DEMO_CONSENT_VERSION,
          guardianName: "Демо: законный представитель",
          relation: "законный представитель",
          processing: true,
          research: false,
          recordedById: userId,
          grantedAt: assessedAt,
        },
      });

      await tx.assessment.create({
        data: {
          childId: child.id,
          authorId: userId,
          kind: "initial",
          scores: toJson(sim.assessment.scores),
          levels: toJson(sim.assessment.levels),
          levelsAfter: toJson(sim.assessment.levels),
          createdAt: assessedAt,
        },
      });

      for (const s of sim.sessions) {
        const startedAt = dateAtKz(s.date, 10, 0);
        const completedAt = dateAtKz(s.date, 10, Math.min(55, Math.round(s.plan.totalMin)));
        await tx.lesson.create({
          data: {
            childId: child.id,
            specialistUserId: userId,
            status: "completed",
            plannedFor: startedAt,
            startedAt,
            completedAt,
            plan: toJson(s.plan),
            modelBefore: toJson(s.modelBefore),
            modelAfter: toJson(s.outcome.model),
            outcome: toJson(s.outcome),
            currentIndex: s.plan.items.length,
            items: { create: itemsFromPlan(s.plan, s.results, completedAt) },
          },
        });
      }

      await tx.childModel.create({ data: { childId: child.id, ...modelToRow(sim.model) } });

      // Занятие на сегодня — у детей, с которыми уже идут занятия (Даниял: «оценка проведена, занятия не начаты»).
      if (sim.sessions.length > 0) {
        const hour = spec.id === "amir" ? 11 : 15;
        await tx.lesson.create({
          data: {
            childId: child.id,
            specialistUserId: userId,
            status: "planned",
            plannedFor: dateAtKz(isoDate(now), hour, 0),
            plan: toJson(sim.nextPlan),
            modelBefore: toJson(sim.model),
            items: { create: itemsFromPlan(sim.nextPlan) },
          },
        });
      }
    });
  }
}
