import "server-only";
import { notFound } from "next/navigation";
import { childScope, type AuthContext } from "@/lib/auth/context";
import { prisma } from "@/lib/db";

/**
 * Ребёнок, доступный в контексте (своя организация; рядовой специалист — только свои дети).
 * Чужой или несуществующий → 404 (не раскрываем, что запись существует).
 */
export async function getAccessibleChild(ctx: AuthContext, childId: string) {
  const child = await prisma.child.findFirst({ where: { id: childId, ...childScope(ctx) } });
  if (!child) notFound();
  return child;
}

export class ProcessingStoppedError extends Error {
  constructor() {
    super("Обработка данных остановлена: согласие законного представителя отозвано.");
  }
}

/** Запись (оценка, план, занятие) возможна только при действующем согласии и активном профиле. */
export function assertChildWritable(child: { status: string }) {
  if (child.status !== "active") throw new ProcessingStoppedError();
}

/** Занятие, доступное в контексте (через ребёнка). */
export async function getAccessibleLesson(ctx: AuthContext, lessonId: string) {
  const lesson = await prisma.lesson.findFirst({
    where: { id: lessonId, child: childScope(ctx) },
    include: {
      child: true,
      items: { orderBy: { position: "asc" } },
    },
  });
  if (!lesson) notFound();
  return lesson;
}
